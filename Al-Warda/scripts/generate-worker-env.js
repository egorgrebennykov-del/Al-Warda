import { writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const targetFile = path.resolve(rootDir, "server", "workerEnv.js");

// Load non-secret defaults from `.env`; credentials must be provided to the
// Worker through runtime bindings and must never be embedded in its bundle.
dotenv.config({ path: path.resolve(rootDir, ".env") });

const KEYS = [
  "SUPABASE_ANON_KEY",
  "VITE_SUPABASE_ANON_KEY",
  "SUPPORT_EMAIL",
  "VITE_EMAILJS_SERVICE_ID",
  "VITE_EMAILJS_TEMPLATE_ID",
  "VITE_EMAILJS_PUBLIC_KEY",
  "EMAILJS_REPLY_TO",
  "NHOST_GRAPHQL_URL",
  "PAYPAL_CLIENT_ID",
  "VITE_PAYPAL_CLIENT_ID",
  "PAYPAL_SANDBOX_CLIENT_ID",
  "SANDBOX_PAYPAL_CLIENT_ID",
  "PAYPAL_TEST_CLIENT_ID",
  "PAYPAL_LIVE_CLIENT_ID",
  "PAYPAL_ENVIRONMENT",
  "PAYPAL_MODE",
  "PAYPAL_ENV",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_REDIRECT_URI",
  "BLAZO_API_URL",
  "BLAZO_STORE_ID",
];

// Always write workerEnv.js — even with an empty object — so the static
// `import workerEnv from "./workerEnv.js"` in server/worker.js always resolves
// during the Worker bundle step (including Cloudflare Git-integration builds
// where `.env` is absent). This module contains public defaults only; runtime
// secrets are supplied through Worker bindings.
const envObj = {};
for (const key of KEYS) {
  if (process.env[key]) {
    envObj[key] = process.env[key];
  }
}
const content = `// Auto-generated during build\nexport default ${JSON.stringify(envObj, null, 2)};\n`;
writeFileSync(targetFile, content, "utf8");
console.log(
  `[generate-worker-env] Wrote workerEnv.js with ${Object.keys(envObj).length} env key(s).`,
);
