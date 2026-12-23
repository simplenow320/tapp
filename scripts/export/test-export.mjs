#!/usr/bin/env node
// Tests for the monthly export and "export my data". LOCAL TEST DATABASE ONLY.
// Run: EXPORT_TEST_DATABASE_URL=postgresql://...@127.0.0.1:PORT/db node scripts/export/test-export.mjs
// It builds a throwaway schema with two fake users, checks each export, then removes that schema.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const CORE = "artifacts/api-server/src/lib/userDataExport.ts"; // "export my data" module, relative to repo root

const url = process.env.EXPORT_TEST_DATABASE_URL;
if (!url) {
  console.log("Set EXPORT_TEST_DATABASE_URL to a LOCAL test database to run these tests. Skipped.");
  process.exit(0);
}
const host = new URL(url).hostname;
if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
  console.error("Refusing to run: these tests only run against a local test database.");
  process.exit(1);
}

function loadPg() {
  for (const d of [process.env.PG_MODULE_DIR, ROOT, "lib/db", "artifacts/api-server", "scripts", "server"].filter(Boolean)) {
    try {
      return createRequire(path.join(path.resolve(ROOT, d), "package.json"))("pg");
    } catch {}
  }
  throw new Error("pg not found");
}
const { Pool } = loadPg();
const pool = new Pool({ connectionString: url, max: 2 });
const S = `export_test_${process.pid}`;
let failed = 0;
async function t(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${e.message}`);
  }
}

await pool.query(`create schema ${S}`);
try {
  await pool.query(`
    create table ${S}.users (id integer primary key, email text, password_hash text, org_id integer);
    create table ${S}.notes (id serial primary key, user_id integer, org_id integer, body text);
    create table ${S}.cards (id serial primary key, owner_id integer, title text, api_key text);
    create table ${S}.orgs (id integer primary key, name text);
    create table ${S}.session (sid text primary key, sess text);
    create table ${S}.profiles (id integer primary key, user_id integer, stage_name text);
    create table ${S}.plans (id serial primary key, profile_id integer, step text);
    insert into ${S}.profiles values (501,1,'Stage A'),(502,2,'Stage B');
    insert into ${S}.plans (profile_id, step) values (501,'plan a'),(502,'plan b');
    insert into ${S}.users values (1,'a@test.dev','HASH_A',10),(2,'b@test.dev','HASH_B',20);
    insert into ${S}.notes (user_id, org_id, body) values (1,10,'note a1'),(1,10,'line one
line two, "quoted"'),(2,20,'note b1');
    insert into ${S}.cards (owner_id, title, api_key) values (1,'card a','KEY_A'),(2,'card b','KEY_B');
    insert into ${S}.orgs values (10,'Org A'),(20,'Org B');
    insert into ${S}.session values ('s1','SESSION_SECRET');
  `);

  const { collectUserData } = await import(pathToFileURL(path.join(ROOT, CORE)).href);
  const cfg = { app: "test", usersTable: "users", usersIdColumn: "id", ownerColumns: ["user_id", "owner_id"], schema: S };

  await t("export my data: has the user's own rows", async () => {
    const d = await collectUserData(pool, 1, cfg);
    assert.equal(d.counts.users, 1);
    assert.equal(d.counts.notes, 2);
    assert.equal(d.counts.cards, 1);
    assert.equal(d.tables.users[0].email, "a@test.dev");
  });
  await t("export my data: has NO other user's rows", async () => {
    const d = await collectUserData(pool, 1, cfg);
    const txt = JSON.stringify(d);
    for (const bad of ["b@test.dev", "note b1", "card b", "Org B"]) assert.ok(!txt.includes(bad), `found ${bad}`);
  });
  await t("export my data: no passwords, keys or sessions", async () => {
    const txt = JSON.stringify(await collectUserData(pool, 1, cfg));
    for (const bad of ["HASH_A", "KEY_A", "SESSION_SECRET", "password_hash", "api_key"]) assert.ok(!txt.includes(bad), `found ${bad}`);
  });
  await t("export my data: linked profile rows come along, other profile rows do not", async () => {
    const d = await collectUserData(pool, 1, cfg, [{ table: "profiles", columns: ["profile_id"], ids: [501] }]);
    assert.equal(d.counts.plans, 1);
    assert.equal(d.tables.plans[0].step, "plan a");
    assert.ok(!JSON.stringify(d).includes("plan b") && !JSON.stringify(d).includes("Stage B"));
  });
  await t("export my data: unknown or empty user gets nothing", async () => {
    const d = await collectUserData(pool, 999, cfg);
    assert.deepEqual(d.counts, {});
    await assert.rejects(() => collectUserData(pool, "", cfg));
  });

  process.env.EXPORT_SCHEMA = S;
  process.env.EXPORT_TENANT_COLUMN = "org_id";
  const { runExport } = await import(pathToFileURL(path.join(HERE, "monthly-export.mjs")).href);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "monthly-export-test-"));
  const before = (await pool.query(`select count(*)::int n from ${S}.notes`)).rows[0].n;
  const { outDir, manifest } = await runExport({ databaseUrl: url, outRoot: out, log: () => {} });

  await t("monthly export: one CSV per table plus manifest", async () => {
    for (const f of ["users", "notes", "cards", "orgs"]) assert.ok(fs.existsSync(path.join(outDir, "all", `${f}.csv`)), f);
    assert.ok(fs.existsSync(path.join(outDir, "manifest.json")));
    assert.equal(manifest.tables.notes.rows, 3);
    assert.equal(manifest.tables.session.skipped, "excluded table");
    assert.ok(manifest.readOnly);
  });
  await t("monthly export: CSV keeps commas, quotes and new lines intact", async () => {
    const csv = fs.readFileSync(path.join(outDir, "all", "notes.csv"), "utf8");
    assert.ok(csv.includes('"line one\nline two, ""quoted"""'));
  });
  await t("monthly export: secrets left out", async () => {
    const all = fs.readdirSync(path.join(outDir, "all")).map((f) => fs.readFileSync(path.join(outDir, "all", f), "utf8")).join("");
    for (const bad of ["HASH_A", "KEY_B", "SESSION_SECRET"]) assert.ok(!all.includes(bad), bad);
    assert.deepEqual(manifest.tables.users.excludedColumns, ["password_hash"]);
  });
  await t("monthly export: per customer/org folders hold only that org", async () => {
    const a = fs.readFileSync(path.join(outDir, "by-tenant", "10", "notes.csv"), "utf8");
    const b = fs.readFileSync(path.join(outDir, "by-tenant", "20", "notes.csv"), "utf8");
    assert.ok(a.includes("note a1") && !a.includes("note b1"));
    assert.ok(b.includes("note b1") && !b.includes("note a1"));
    assert.equal(manifest.tenants["10"].notes, 2);
  });
  await t("monthly export: read only, database unchanged", async () => {
    const after = (await pool.query(`select count(*)::int n from ${S}.notes`)).rows[0].n;
    assert.equal(after, before);
  });
  await t("monthly export: OFF unless MONTHLY_EXPORT_ENABLED=true", async () => {
    const { spawnSync } = await import("node:child_process");
    const off = fs.mkdtempSync(path.join(os.tmpdir(), "monthly-export-off-"));
    const env = { ...process.env, EXPORT_DIR: off, EXPORT_DATABASE_URL: url };
    delete env.MONTHLY_EXPORT_ENABLED;
    const r = spawnSync(process.execPath, [path.join(HERE, "monthly-export.mjs")], { env, encoding: "utf8" });
    assert.equal(r.status, 0);
    assert.match(r.stdout, /OFF/);
    assert.deepEqual(fs.readdirSync(off), []);
  });
} finally {
  await pool.query(`drop schema ${S} cascade`);
  await pool.end();
}
console.log(failed ? `\n${failed} test(s) failed` : "\nAll export tests passed");
process.exit(failed ? 1 : 0);
