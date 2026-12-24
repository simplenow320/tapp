/**
 * One-time upgrade: wrap every old fast SHA-256 password hash in scrypt.
 *
 * People keep their passwords; nobody is logged out. Each wrapped hash is
 * upgraded again to a plain scrypt hash the next time that person logs in.
 *
 *   DATABASE_URL=... SESSION_SECRET=... tsx scripts/wrap-legacy-password-hashes.ts          (dry run, counts only)
 *   DATABASE_URL=... SESSION_SECRET=... tsx scripts/wrap-legacy-password-hashes.ts --apply  (writes)
 *
 * SESSION_SECRET is not used to wrap, but must be the live value so logins keep
 * working afterwards (it is part of the old hash). Take a database backup first.
 */
import { sql } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { isLegacyHash, wrapLegacyHash } from "../src/lib/passwords";

const apply = process.argv.includes("--apply");

const rows = await db
  .select({ id: usersTable.id, passwordHash: usersTable.passwordHash })
  .from(usersTable)
  .where(sql`${usersTable.passwordHash} ~ '^[0-9a-f]{64}$'`);

console.log(`${rows.length} account(s) still on the old fast hash.`);
if (!apply) {
  console.log("Dry run. Re-run with --apply to wrap them.");
  process.exit(0);
}

let done = 0;
for (const row of rows) {
  if (!isLegacyHash(row.passwordHash)) continue;
  const wrapped = await wrapLegacyHash(row.passwordHash!);
  // Only update if the value did not change in the meantime (e.g. a login upgraded it).
  await db
    .update(usersTable)
    .set({ passwordHash: wrapped })
    .where(sql`${usersTable.id} = ${row.id} AND ${usersTable.passwordHash} = ${row.passwordHash}`);
  done++;
}
console.log(`Wrapped ${done} account(s).`);
process.exit(0);
