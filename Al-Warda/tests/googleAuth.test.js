import test from "node:test";
import assert from "node:assert/strict";
import worker from "../server/worker.js";
import { createMemoryRevocationKv } from "../server/authGuard.js";
import {
  GOOGLE_JWKS_URL,
  GOOGLE_OAUTH_COOKIE_NAME,
  GOOGLE_TOKEN_URL,
  _resetGoogleAuthCachesForTests,
} from "../server/googleAuthService.js";

function b64url(input) {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : input instanceof Uint8Array
        ? input
        : new Uint8Array(input);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function createRsaTestSigner() {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const pubJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const kid = "test-google-key-1";
  const jwks = { keys: [{ ...pubJwk, kid, alg: "RS256", use: "sig" }] };

  async function signJwt(claims, overrideKid = kid) {
    const header = { alg: "RS256", typ: "JWT", kid: overrideKid };
    const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
    const sig = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      pair.privateKey,
      new TextEncoder().encode(signingInput),
    );
    return `${signingInput}.${b64url(sig)}`;
  }

  return { jwks, signJwt };
}

function extractCookieValue(setCookieHeaders, name) {
  const arr = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  for (const h of arr) {
    const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(String(h || ""));
    if (m) return m[1];
  }
  return "";
}

test("Google OAuth 2.0 + OIDC + PKCE full lifecycle: signup, repeat login, safe linking preserving roles, unverified email block, cancel, CSRF/replay protection, session persistence, and logout", async () => {
  const prevFetch = globalThis.fetch;
  _resetGoogleAuthCachesForTests();
  const { jwks, signJwt } = await createRsaTestSigner();
  const sharedKv = createMemoryRevocationKv();

  const env = {
    ENVIRONMENT: "production",
    SESSION_SECRET: "google-oauth-test-session-secret-123456",
    SESSION_REVOCATION_KV: sharedKv,
    NHOST_GRAPHQL_URL: "https://mock-nhost.local/v1/graphql",
    NHOST_ADMIN_SECRET: "mock-nhost-admin-secret",
    GOOGLE_CLIENT_ID: "google-test-client-id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "google-test-client-secret-never-exposed",
  };

  // In-memory mock app_user DB with one pre-existing privileged email/password account
  const usersDb = [
    {
      id: "existing-admin-uuid",
      firstname: "Egor",
      lastname: "Admin",
      email: "existing.admin@example.com",
      password_hash: "$2b$10$existinghashvalue",
      status: "privileged",
      role: JSON.stringify(["admin", "vip"]),
      phone: "+359879485078",
      adresses: [{ id: "addr_1", city: "Sofia", street: "Vitosha 1" }],
    },
  ];

  let activeClaimsFactory = null;
  let lastTokenExchangeBody = "";

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u === GOOGLE_JWKS_URL) {
      return new Response(JSON.stringify(jwks), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (u === GOOGLE_TOKEN_URL) {
      lastTokenExchangeBody = String(opts.body || "");
      const claims = activeClaimsFactory();
      const idToken = await signJwt(claims);
      return new Response(JSON.stringify({ id_token: idToken, access_token: "mock-access" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (u === env.NHOST_GRAPHQL_URL) {
      const body = JSON.parse(opts.body || "{}");
      if (body.query?.includes("GoogleUserLookup")) {
        const gid = body.variables.googleContains?.[0]?.googleId;
        const email = String(body.variables.email || "").toLowerCase();
        const byGoogle = usersDb.filter(
          (row) =>
            Array.isArray(row.adresses) &&
            row.adresses.some((a) => a?.__type === "oauth_google" && a.googleId === gid),
        );
        const byEmail = usersDb.filter((row) => String(row.email || "").toLowerCase() === email);
        return new Response(JSON.stringify({ data: { byGoogle, byEmail } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (body.query?.includes("InsertGoogleUser")) {
        const obj = body.variables.obj;
        const created = { id: `new-google-user-${usersDb.length + 1}`, ...obj };
        usersDb.push(created);
        return new Response(JSON.stringify({ data: { insert_app_user_one: created } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (body.query?.includes("LinkGoogleUser")) {
        const target = usersDb.find((row) => row.id === body.variables.id);
        if (target) Object.assign(target, body.variables.changes);
        return new Response(
          JSON.stringify({ data: { update_app_user: { returning: target ? [target] : [] } } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
    }
    return new Response("Not found", { status: 404 });
  };

  async function startOAuth(redirect = "/profile", mode = "login") {
    const startRes = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/start?redirect=${encodeURIComponent(redirect)}&mode=${mode}`,
      ),
      env,
      {},
    );
    assert.equal(startRes.status, 302);
    const loc = new URL(startRes.headers.get("location"));
    assert.equal(loc.origin, "https://accounts.google.com");
    assert.equal(loc.searchParams.get("code_challenge_method"), "S256");
    assert.ok(loc.searchParams.get("code_challenge"));
    const state = loc.searchParams.get("state");
    const nonce = loc.searchParams.get("nonce");
    const setCookie = startRes.headers.get("set-cookie") || "";
    assert.ok(setCookie.includes(`${GOOGLE_OAUTH_COOKIE_NAME}=`));
    assert.ok(setCookie.includes("HttpOnly"));
    assert.ok(setCookie.includes("Secure"));
    const oauthCookieVal = extractCookieValue(setCookie, GOOGLE_OAUTH_COOKIE_NAME);
    return { state, nonce, oauthCookie: `${GOOGLE_OAUTH_COOKIE_NAME}=${oauthCookieVal}` };
  }

  try {
    // 0. Config endpoint reports enabled without leaking client secret
    const cfgRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/google/config"),
      env,
      {},
    );
    assert.equal(cfgRes.status, 200);
    const cfgRaw = await cfgRes.text();
    assert.ok(!cfgRaw.includes(env.GOOGLE_CLIENT_SECRET));
    assert.equal(JSON.parse(cfgRaw).enabled, true);

    // 1. New user registration via Google
    const flow1 = await startOAuth("/checkout", "signup");
    activeClaimsFactory = () => ({
      iss: "https://accounts.google.com",
      aud: env.GOOGLE_CLIENT_ID,
      sub: "google-sub-new-001",
      email: "new.buyer@gmail.com",
      email_verified: true,
      given_name: "Elena",
      family_name: "Petrova",
      picture: "https://lh3.googleusercontent.com/a/elena",
      nonce: flow1.nonce,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const cb1 = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/callback?code=auth-code-1&state=${encodeURIComponent(flow1.state)}`,
        { headers: { cookie: flow1.oauthCookie } },
      ),
      env,
      {},
    );
    assert.equal(cb1.status, 302);
    assert.equal(
      cb1.headers.get("location"),
      "https://al-warda.egor-grebennykov.workers.dev/checkout?welcome_gender=1",
    );
    assert.ok(lastTokenExchangeBody.includes("code_verifier="), "PKCE code_verifier must be sent");
    assert.equal(usersDb.length, 2, "New user must be created in app_user");
    const newUser = usersDb[1];
    assert.equal(newUser.email, "new.buyer@gmail.com");
    assert.equal(newUser.firstname, "Elena");
    assert.equal(newUser.status, "user");
    const setCookies1 = cb1.headers.getSetCookie ? cb1.headers.getSetCookie() : [cb1.headers.get("set-cookie")];
    const sessionVal1 = extractCookieValue(setCookies1, "alwarda_session");
    assert.ok(sessionVal1, "HttpOnly alwarda_session cookie must be issued");

    // 1b. Session persists across reload (GET /api/auth/me) & logout revokes it
    const meRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/me", {
        headers: { cookie: `alwarda_session=${sessionVal1}` },
      }),
      env,
      {},
    );
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.authenticated, true);
    assert.equal(meJson.user.email, "new.buyer@gmail.com");

    const logoutRes = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/logout", {
        method: "POST",
        headers: { cookie: `alwarda_session=${sessionVal1}` },
      }),
      env,
      {},
    );
    assert.equal(logoutRes.status, 200);
    const meAfterLogout = await worker.fetch(
      new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/me", {
        headers: { cookie: `alwarda_session=${sessionVal1}` },
      }),
      env,
      {},
    );
    assert.equal(meAfterLogout.status, 401);

    // 2. Replay of the same OAuth callback is blocked (oauth_error=replay)
    const replayRes = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/callback?code=auth-code-1&state=${encodeURIComponent(flow1.state)}`,
        { headers: { cookie: flow1.oauthCookie } },
      ),
      env,
      {},
    );
    assert.equal(replayRes.status, 302);
    assert.ok(replayRes.headers.get("location").includes("oauth_error=replay"));

    // 3. Repeat login of existing Google user does NOT create a duplicate
    const flow2 = await startOAuth("/", "login");
    activeClaimsFactory = () => ({
      iss: "https://accounts.google.com",
      aud: env.GOOGLE_CLIENT_ID,
      sub: "google-sub-new-001",
      email: "new.buyer@gmail.com",
      email_verified: true,
      given_name: "Elena",
      family_name: "Petrova",
      nonce: flow2.nonce,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const cb2 = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/callback?code=auth-code-2&state=${encodeURIComponent(flow2.state)}`,
        { headers: { cookie: flow2.oauthCookie } },
      ),
      env,
      {},
    );
    assert.equal(cb2.status, 302);
    assert.equal(cb2.headers.get("location"), "https://al-warda.egor-grebennykov.workers.dev/");
    assert.equal(usersDb.length, 2, "Must not create duplicate account on repeat login");

    // 4. Existing email/password admin account safely links Google while preserving roles, status & addresses
    const flow3 = await startOAuth("/privileged", "login");
    activeClaimsFactory = () => ({
      iss: "https://accounts.google.com",
      aud: env.GOOGLE_CLIENT_ID,
      sub: "google-sub-admin-999",
      email: "existing.admin@example.com",
      email_verified: true,
      given_name: "Egor",
      family_name: "Admin",
      picture: "https://lh3.googleusercontent.com/a/egor",
      nonce: flow3.nonce,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const cb3 = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/callback?code=auth-code-3&state=${encodeURIComponent(flow3.state)}`,
        { headers: { cookie: flow3.oauthCookie } },
      ),
      env,
      {},
    );
    assert.equal(cb3.status, 302);
    assert.equal(usersDb.length, 2, "Must link to existing account without duplicate");
    assert.equal(usersDb[0].status, "privileged");
    assert.equal(usersDb[0].adresses.some((a) => a.id === "addr_1"), true, "Existing delivery addresses preserved");
    assert.equal(
      usersDb[0].adresses.some((a) => a.__type === "oauth_google" && a.googleId === "google-sub-admin-999"),
      true,
    );
    const adminCookies = cb3.headers.getSetCookie ? cb3.headers.getSetCookie() : [cb3.headers.get("set-cookie")];
    const adminSession = extractCookieValue(adminCookies, "alwarda_session");
    const adminMe = await (
      await worker.fetch(
        new Request("https://al-warda.egor-grebennykov.workers.dev/api/auth/me", {
          headers: { cookie: `alwarda_session=${adminSession}` },
        }),
        env,
        {},
      )
    ).json();
    assert.equal(adminMe.user.status, "privileged");
    assert.ok(adminMe.user.roles.includes("admin"));

    // 5. Unverified Google email is rejected (no automatic linking)
    const flow4 = await startOAuth("/", "login");
    activeClaimsFactory = () => ({
      iss: "https://accounts.google.com",
      aud: env.GOOGLE_CLIENT_ID,
      sub: "google-sub-unverified",
      email: "existing.admin@example.com",
      email_verified: false,
      nonce: flow4.nonce,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const cb4 = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/callback?code=auth-code-4&state=${encodeURIComponent(flow4.state)}`,
        { headers: { cookie: flow4.oauthCookie } },
      ),
      env,
      {},
    );
    assert.equal(cb4.status, 302);
    assert.ok(cb4.headers.get("location").includes("oauth_error=unverified_email"));

    // 6. User cancels Google authorization (access_denied)
    const flow5 = await startOAuth("/", "login");
    const cancelRes = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/callback?error=access_denied&state=${encodeURIComponent(flow5.state)}`,
        { headers: { cookie: flow5.oauthCookie } },
      ),
      env,
      {},
    );
    assert.equal(cancelRes.status, 302);
    assert.ok(cancelRes.headers.get("location").includes("oauth_error=cancelled"));

    // 7. CSRF state mismatch is rejected
    const flow6 = await startOAuth("/", "login");
    const csrfRes = await worker.fetch(
      new Request(
        `https://al-warda.egor-grebennykov.workers.dev/api/auth/google/callback?code=auth-code-6&state=forged-csrf-state`,
        { headers: { cookie: flow6.oauthCookie } },
      ),
      env,
      {},
    );
    assert.equal(csrfRes.status, 302);
    assert.ok(csrfRes.headers.get("location").includes("oauth_error=invalid_state"));
  } finally {
    globalThis.fetch = prevFetch;
    _resetGoogleAuthCachesForTests();
  }
});
