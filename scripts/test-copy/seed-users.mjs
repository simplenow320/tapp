// Creates fake test users for the tapp test copy only, via the signup API.
// testusera + testuserb -> ordinary users
// testadmin             -> operator (its email is in ADMIN_EMAILS)
// Random passwords and the returned bearer tokens are saved to
// test-accounts.txt (private, gitignored).
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const APP_PORT = Number(process.env.TESTCOPY_APP_PORT || 8097);
const BASE = `http://127.0.0.1:${APP_PORT}`;
const pw = () => "T" + randomBytes(9).toString("base64url") + "9!";
const names = ["testusera", "testuserb", "testadmin"];
const out = [];
for (const u of names) {
  const password = pw();
  const r = await fetch(`${BASE}/api/auth/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: u, email: `${u}@tapp-test.dev`, password }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 409) {
    throw new Error(`signup ${u} failed: ${r.status} ${JSON.stringify(body)}`);
  }
  out.push(`${u}@tapp-test.dev  ${password}  token=${body.token ?? ""}`);
}
writeFileSync(
  path.join(ROOT, "test-accounts.txt"),
  "tapp TEST COPY accounts (fake, local only)\n\n" + out.join("\n") + "\n",
  { mode: 0o600 },
);
console.log("Seeded 3 fake users. Logins saved in test-accounts.txt (private).");
