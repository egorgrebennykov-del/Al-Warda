/**
 * Server-side Google OAuth 2.0 / OpenID Connect + PKCE + JWKS RS256 Service
 *
 * - Zero external dependencies (pure Web Crypto API — works on Cloudflare Workers & Node 20+).
 * - Reads GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and optional GOOGLE_REDIRECT_URI exclusively server-side.
 * - Never exposes GOOGLE_CLIENT_SECRET to the browser.
 * - Uses HMAC-signed HttpOnly short-lived OAuth state cookie + PKCE S256 + nonce + replay protection.
 * - Cryptographically verifies Google ID token RS256 signature via Google JWKS, plus iss, aud, exp, nonce, and email_verified === true.
 */

import workerEnv from "./workerEnv.js";
import { getSessionSecret } from "./authGuard.js";

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
export const GOOGLE_OAUTH_COOKIE_NAME = "alwarda_google_oauth";
const OAUTH_STATE_TTL_SEC = 600; // 10 minutes
const ALLOWED_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// In-memory JWKS cache (refreshed every 1 hour or on unknown kid)
let jwksCache = { keys: [], fetchedAtMs: 0 };
const JWKS_TTL_MS = 60 * 60 * 1000;

// In-memory replay guard fallback (used alongside SESSION_REVOCATION_KV)
const consumedOAuthStates = new Map();

function base64UrlEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < arr.length; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecodeToBytes(str) {
  const b64 = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBase64Url(numBytes = 32) {
  const bytes = new Uint8Array(numBytes);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

function timingSafeEqualStr(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (sa.length !== sb.length || sa.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i += 1) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

export function getGoogleOAuthConfig(env = {}, requestUrl = "") {
  const merged = { ...(workerEnv || {}), ...(env || {}) };
  const clientId = String(
    merged.GOOGLE_CLIENT_ID || globalThis.process?.env?.GOOGLE_CLIENT_ID || "",
  ).trim();
  const clientSecret = String(
    merged.GOOGLE_CLIENT_SECRET || globalThis.process?.env?.GOOGLE_CLIENT_SECRET || "",
  ).trim();
  const explicitRedirect = String(
    merged.GOOGLE_REDIRECT_URI || globalThis.process?.env?.GOOGLE_REDIRECT_URI || "",
  ).trim();

  let redirectUri = explicitRedirect;
  if (!redirectUri && requestUrl) {
    try {
      redirectUri = `${new URL(requestUrl).origin}/api/auth/google/callback`;
    } catch {
      redirectUri = "";
    }
  }

  return {
    configured: Boolean(clientId && clientSecret && redirectUri),
    clientId,
    clientSecret,
    redirectUri,
  };
}

export function sanitizePostLoginRedirect(rawRedirect) {
  const s = String(rawRedirect || "").trim();
  if (!s || !s.startsWith("/") || s.startsWith("//") || s.includes("\\")) {
    return "/";
  }
  return s.slice(0, 256);
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signOAuthStatePayload(payload, env = {}) {
  const secret = getSessionSecret(env);
  if (!secret) throw new Error("Session secret is not configured");
  const encoded = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(encoded));
  return `${encoded}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function verifyOAuthStatePayload(token, env = {}) {
  const secret = getSessionSecret(env);
  if (!secret || typeof token !== "string" || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sigPart] = parts;
  try {
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlDecodeToBytes(sigPart);
    const ok = await crypto.subtle.verify("HMAC", key, sigBytes, encoder.encode(encoded));
    if (!ok) return null;
    const payload = JSON.parse(decoder.decode(base64UrlDecodeToBytes(encoded)));
    if (!payload || typeof payload !== "object") return null;
    if (!payload.exp || Date.now() > Number(payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function createGoogleAuthRequest({ env = {}, requestUrl, redirect = "/", mode = "login" }) {
  const cfg = getGoogleOAuthConfig(env, requestUrl);
  if (!cfg.configured) {
    throw new Error("Google OAuth is not configured");
  }

  const state = randomBase64Url(32);
  const codeVerifier = randomBase64Url(32);
  const nonce = randomBase64Url(16);
  const challengeDigest = await crypto.subtle.digest("SHA-256", encoder.encode(codeVerifier));
  const codeChallenge = base64UrlEncode(new Uint8Array(challengeDigest));

  const safeRedirect = sanitizePostLoginRedirect(redirect);
  const safeMode = mode === "signup" ? "signup" : "login";

  const stateCookieValue = await signOAuthStatePayload(
    {
      state,
      codeVerifier,
      nonce,
      redirect: safeRedirect,
      mode: safeMode,
      exp: Date.now() + OAUTH_STATE_TTL_SEC * 1000,
    },
    env,
  );

  const authUrl = new URL(GOOGLE_AUTH_URL);
  authUrl.searchParams.set("client_id", cfg.clientId);
  authUrl.searchParams.set("redirect_uri", cfg.redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("nonce", nonce);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  return {
    authorizationUrl: authUrl.toString(),
    state,
    stateCookieValue,
    maxAgeSec: OAUTH_STATE_TTL_SEC,
  };
}

export async function consumeOAuthStateReplayGuard(state, env = {}) {
  const cleanState = String(state || "").trim();
  if (!cleanState) return false;
  const now = Date.now();

  // Prune expired local entries
  for (const [k, exp] of consumedOAuthStates.entries()) {
    if (exp <= now) consumedOAuthStates.delete(k);
  }
  if (consumedOAuthStates.has(cleanState)) {
    return false;
  }

  const kv = env?.SESSION_REVOCATION_KV || null;
  const kvKey = `oauth_google_used:${cleanState}`;
  if (kv) {
    const existing = await kv.get(kvKey).catch(() => null);
    if (existing) {
      consumedOAuthStates.set(cleanState, now + OAUTH_STATE_TTL_SEC * 1000);
      return false;
    }
    await kv.put(kvKey, "1", { expirationTtl: OAUTH_STATE_TTL_SEC }).catch(() => {});
  }

  consumedOAuthStates.set(cleanState, now + OAUTH_STATE_TTL_SEC * 1000);
  return true;
}

export async function exchangeGoogleAuthCode({ code, codeVerifier, env = {}, requestUrl }) {
  const cfg = getGoogleOAuthConfig(env, requestUrl);
  if (!cfg.configured) {
    throw new Error("Google OAuth is not configured");
  }

  const form = new URLSearchParams({
    code: String(code || ""),
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: cfg.redirectUri,
    grant_type: "authorization_code",
    code_verifier: String(codeVerifier || ""),
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.id_token) {
    throw new Error("Failed to exchange Google authorization code");
  }
  return json;
}

async function fetchGoogleJwks(forceRefresh = false) {
  if (!forceRefresh && jwksCache.keys.length > 0 && Date.now() - jwksCache.fetchedAtMs < JWKS_TTL_MS) {
    return jwksCache.keys;
  }
  const res = await fetch(GOOGLE_JWKS_URL, { method: "GET" });
  if (!res.ok) throw new Error("Failed to fetch Google JWKS");
  const json = await res.json().catch(() => null);
  const keys = Array.isArray(json?.keys) ? json.keys : [];
  if (keys.length === 0) throw new Error("Google JWKS response contained no keys");
  jwksCache = { keys, fetchedAtMs: Date.now() };
  return keys;
}

/**
 * Cryptographically verifies a Google OpenID Connect ID token (RS256) via Google JWKS,
 * checking signature, iss, aud, exp, nonce, sub, and email_verified === true.
 */
export async function verifyGoogleIdToken({ idToken, expectedClientId, expectedNonce }) {
  if (typeof idToken !== "string" || idToken.split(".").length !== 3) {
    throw new Error("Malformed Google ID token");
  }
  const [headerB64, payloadB64, sigB64] = idToken.split(".");
  let header;
  let claims;
  try {
    header = JSON.parse(decoder.decode(base64UrlDecodeToBytes(headerB64)));
    claims = JSON.parse(decoder.decode(base64UrlDecodeToBytes(payloadB64)));
  } catch {
    throw new Error("Unable to decode Google ID token");
  }

  if (header?.alg !== "RS256" || !header?.kid) {
    throw new Error("Unsupported Google ID token algorithm");
  }

  // Locate JWK by kid (refresh JWKS once if key rotated)
  let keys = await fetchGoogleJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
  if (!jwk) {
    keys = await fetchGoogleJwks(true);
    jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
  }
  if (!jwk) {
    throw new Error("Google signing key not found");
  }

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signingInput = encoder.encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlDecodeToBytes(sigB64);
  const validSig = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    signatureBytes,
    signingInput,
  );
  if (!validSig) {
    throw new Error("Invalid Google ID token signature");
  }

  // Validate standard OIDC claims
  const nowSec = Math.floor(Date.now() / 1000);
  if (!ALLOWED_ISSUERS.has(String(claims.iss || ""))) {
    throw new Error("Invalid Google ID token issuer");
  }
  if (String(claims.aud || "") !== String(expectedClientId || "")) {
    throw new Error("Invalid Google ID token audience");
  }
  if (!Number.isFinite(Number(claims.exp)) || Number(claims.exp) < nowSec - 30) {
    throw new Error("Google ID token has expired");
  }
  if (expectedNonce && !timingSafeEqualStr(claims.nonce, expectedNonce)) {
    throw new Error("Google ID token nonce mismatch");
  }
  if (!claims.sub || typeof claims.sub !== "string") {
    throw new Error("Missing Google subject identifier");
  }
  if (claims.email_verified !== true) {
    const err = new Error("Google account email is not verified");
    err.code = "UNVERIFIED_EMAIL";
    throw err;
  }

  const email = String(claims.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error("Missing valid email in Google ID token");
  }

  const fullName = String(claims.name || "").trim();
  const givenName = String(claims.given_name || "").trim();
  const familyName = String(claims.family_name || "").trim();
  const fallbackParts = fullName ? fullName.split(/\s+/) : [];
  const firstName = givenName || fallbackParts[0] || email.split("@")[0];
  const lastName = familyName || fallbackParts.slice(1).join(" ") || "";
  const picture =
    typeof claims.picture === "string" && /^https:\/\//i.test(claims.picture)
      ? claims.picture.slice(0, 512)
      : "";

  return {
    googleId: claims.sub,
    email,
    emailVerified: true,
    firstName,
    lastName,
    picture,
  };
}

export function extractGoogleMetaFromAdresses(rawAdresses) {
  const list = Array.isArray(rawAdresses)
    ? rawAdresses
    : rawAdresses && typeof rawAdresses === "object"
      ? [rawAdresses]
      : [];
  return list.find((item) => item && typeof item === "object" && item.__type === "oauth_google") || null;
}

export function mergeGoogleMetaIntoAdresses(rawAdresses, googleProfile) {
  const list = Array.isArray(rawAdresses)
    ? rawAdresses
    : rawAdresses && typeof rawAdresses === "object"
      ? [rawAdresses]
      : [];
  const withoutOld = list.filter(
    (item) => !(item && typeof item === "object" && item.__type === "oauth_google"),
  );
  return [
    ...withoutOld,
    {
      __type: "oauth_google",
      googleId: googleProfile.googleId,
      email: googleProfile.email,
      picture: googleProfile.picture || "",
      linkedAt: new Date().toISOString(),
    },
  ];
}

export function parseCookieHeaderValue(cookieHeader, name) {
  if (!cookieHeader || typeof cookieHeader !== "string") return null;
  const target = `${name}=`;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(target)) {
      try {
        return decodeURIComponent(trimmed.slice(target.length));
      } catch {
        return trimmed.slice(target.length);
      }
    }
  }
  return null;
}

export function checkStateMatches(a, b) {
  return timingSafeEqualStr(a, b);
}

export function _resetGoogleAuthCachesForTests() {
  jwksCache = { keys: [], fetchedAtMs: 0 };
  consumedOAuthStates.clear();
}
