// Writes .env.testcopy for the tapp test copy.
// Random secrets. Email, Google, Stripe and object storage are left blank so
// nothing reaches the outside world. Billing is OFF (self-hosted mode).
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const ENVF = path.join(ROOT, ".env.testcopy");
if (existsSync(ENVF) && !process.env.FORCE_ENV) {
  console.log(".env.testcopy already exists, keeping it.");
  process.exit(0);
}
const DB_PORT = Number(process.env.TESTCOPY_DB_PORT || 55434);
const APP_PORT = Number(process.env.TESTCOPY_APP_PORT || 8097);
const rnd = () => randomBytes(32).toString("hex");
const lines = [
  "# tapp TEST COPY. Local only. Never point this at live data.",
  `DATABASE_URL=postgresql://testcopy:testcopy@127.0.0.1:${DB_PORT}/tapp_testcopy`,
  "SUPABASE_DATABASE_URL=",
  `PORT=${APP_PORT}`,
  "NODE_ENV=production",
  `SESSION_SECRET=${rnd()}`,
  `APP_BASE_URL=http://localhost:${APP_PORT}`,
  // Email off (no reset emails leave the box).
  "SENDGRID_API_KEY=",
  "EMAIL_FROM=",
  // Google sign in off.
  "GOOGLE_CLIENT_ID=",
  "GOOGLE_CLIENT_SECRET=",
  // Object storage off.
  "PRIVATE_OBJECT_DIR=",
  "PUBLIC_OBJECT_SEARCH_PATHS=",
  // Billing off (blank Stripe keys).
  "STRIPE_SECRET_KEY=",
  "STRIPE_PRICE_ID_PRO=",
  "STRIPE_WEBHOOK_SECRET=",
  "FREE_PROJECT_LIMIT=1",
  // testadmin is an operator for admin-route testing.
  "ADMIN_EMAILS=testadmin@tapp-test.dev",
  "LOG_LEVEL=info",
  "",
].join("\n");
writeFileSync(ENVF, lines, { mode: 0o600 });
console.log("Wrote .env.testcopy (private, this folder).");
