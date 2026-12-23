#!/usr/bin/env node
// Monthly data export. READ ONLY. OFF by default.
//
// What it does: opens one read-only, snapshot transaction on the app database,
// writes one CSV per table plus a manifest.json into a new dated folder, and
// (when the app is multi-tenant) also one folder per customer/org.
//
// What it never does: write to the database, delete or overwrite files, or
// read secrets from anywhere but environment variables.
//
// Env:
//   MONTHLY_EXPORT_ENABLED=true   required, otherwise the script exits and does nothing
//   EXPORT_DATABASE_URL           database to read (falls back to DATABASE_URL)
//   EXPORT_DIR                    where dated folders go (default ./exports/monthly)
//   EXPORT_TENANT_COLUMN          override the per-customer column from export.config.json
//   EXPORT_SCHEMA                 schema to export (default public)
//   EXPORT_DRY_RUN=true           list what would be exported, write nothing
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");

function loadPg() {
  const dirs = [process.env.PG_MODULE_DIR, ROOT, "lib/db", "artifacts/api-server", "scripts", "server"]
    .filter(Boolean)
    .map((d) => path.resolve(ROOT, d));
  for (const d of dirs) {
    try {
      return createRequire(path.join(d, "package.json"))("pg");
    } catch {}
  }
  throw new Error("Could not find the 'pg' package. Run the app's install first, or set PG_MODULE_DIR.");
}

const DEFAULT_EXCLUDE_TABLES = [
  "session", "sessions", "user_sessions", "__drizzle_migrations",
  "oauth_codes", "email_login_codes", "verification_codes", "password_reset_tokens", "password_resets",
];
const DEFAULT_EXCLUDE_COLUMNS =
  "(^|_)(password|passwd|password_hash|hashed_password|secret|api_key|apikey|private_key|access_token|refresh_token|reset_token|verification_token|otp|totp_secret|mfa_secret|magic_token|code_verifier|code_challenge)(_|$)|_hash$|token$|^code$";

export function loadConfig() {
  const f = path.join(HERE, "export.config.json");
  const cfg = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  return {
    app: cfg.app || path.basename(ROOT),
    tenantColumn: process.env.EXPORT_TENANT_COLUMN ?? cfg.tenantColumn ?? null,
    // Tables where the customer id sits in a different column, e.g. { "users": "id" }
    tenantColumnByTable: cfg.tenantColumnByTable || {},
    excludeTables: [...DEFAULT_EXCLUDE_TABLES, ...(cfg.excludeTables || [])],
    excludeColumnPattern: new RegExp(cfg.excludeColumnPattern || DEFAULT_EXCLUDE_COLUMNS, "i"),
    schema: process.env.EXPORT_SCHEMA || cfg.schema || "public",
  };
}

export function csvCell(v) {
  if (v === null || v === undefined) return "";
  let s;
  if (v instanceof Date) s = isNaN(v) ? "" : v.toISOString();
  else if (Buffer.isBuffer(v)) s = v.toString("base64");
  else if (typeof v === "object") s = JSON.stringify(v);
  else s = String(v);
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const csvLine = (arr) => arr.map(csvCell).join(",") + "\n";
const qi = (id) => `"${String(id).replace(/"/g, '""')}"`;
const safeName = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || "_blank";

export async function runExport({ databaseUrl, outRoot, dryRun = false, log = console.log } = {}) {
  const cfg = loadConfig();
  const { Client } = loadPg();
  const stamp = new Date().toISOString().replace(/[:]/g, "").replace(/\..+/, "Z");
  const outDir = path.resolve(outRoot, stamp);
  if (!dryRun) {
    if (fs.existsSync(outDir)) throw new Error(`Folder already exists, not overwriting: ${outDir}`);
    fs.mkdirSync(path.join(outDir, "all"), { recursive: true });
  }
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const manifest = {
    app: cfg.app,
    generatedAt: new Date().toISOString(),
    schema: cfg.schema,
    tenantColumn: cfg.tenantColumn,
    readOnly: true,
    tables: {},
    tenants: {},
  };
  try {
    await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows: tables } = await client.query(
      `select table_name from information_schema.tables
        where table_schema = $1 and table_type = 'BASE TABLE' order by table_name`,
      [cfg.schema],
    );
    for (const { table_name: t } of tables) {
      if (cfg.excludeTables.includes(t)) {
        manifest.tables[t] = { skipped: "excluded table" };
        continue;
      }
      const { rows: cols } = await client.query(
        `select column_name from information_schema.columns
          where table_schema = $1 and table_name = $2 order by ordinal_position`,
        [cfg.schema, t],
      );
      const all = cols.map((c) => c.column_name);
      const keep = all.filter((c) => !cfg.excludeColumnPattern.test(c));
      const dropped = all.filter((c) => !keep.includes(c));
      const tcol = cfg.tenantColumn ? cfg.tenantColumnByTable[t] || cfg.tenantColumn : null;
      const tenantIdx = tcol ? keep.indexOf(tcol) : -1;
      const entry = { rows: 0, columns: keep, excludedColumns: dropped, perTenant: tenantIdx >= 0 };
      manifest.tables[t] = entry;
      if (dryRun || keep.length === 0) continue;

      const file = path.join(outDir, "all", `${safeName(t)}.csv`);
      const hash = crypto.createHash("sha256");
      const write = (f, line) => fs.appendFileSync(f, line);
      const header = csvLine(keep);
      write(file, header);
      hash.update(header);
      const tenantFiles = new Set();
      const cur = `c_${crypto.randomBytes(4).toString("hex")}`;
      await client.query(
        `declare ${cur} no scroll cursor for select ${keep.map(qi).join(", ")} from ${qi(cfg.schema)}.${qi(t)}`,
      );
      for (;;) {
        const r = await client.query({ text: `fetch 2000 from ${cur}`, rowMode: "array" });
        if (r.rows.length === 0) break;
        let chunk = "";
        const byTenant = new Map();
        for (const row of r.rows) {
          const line = csvLine(row);
          chunk += line;
          if (tenantIdx >= 0) {
            const k = row[tenantIdx] == null ? "_none" : safeName(row[tenantIdx]);
            const b = byTenant.get(k) || { s: "", n: 0 };
            b.s += line;
            b.n += 1;
            byTenant.set(k, b);
          }
        }
        write(file, chunk);
        hash.update(chunk);
        entry.rows += r.rows.length;
        for (const [k, { s: lines, n }] of byTenant) {
          const dir = path.join(outDir, "by-tenant", k);
          const tf = path.join(dir, `${safeName(t)}.csv`);
          if (!tenantFiles.has(tf)) {
            fs.mkdirSync(dir, { recursive: true });
            write(tf, header);
            tenantFiles.add(tf);
          }
          write(tf, lines);
          manifest.tenants[k] = manifest.tenants[k] || {};
          manifest.tenants[k][t] = (manifest.tenants[k][t] || 0) + n;
        }
      }
      await client.query(`close ${cur}`);
      entry.sha256 = hash.digest("hex");
      log(`  ${t}: ${entry.rows} rows`);
    }
    await client.query("ROLLBACK");
  } finally {
    await client.end();
  }
  if (!dryRun) fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  return { outDir, manifest };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (process.env.MONTHLY_EXPORT_ENABLED !== "true") {
    console.log("Monthly export is OFF. Set MONTHLY_EXPORT_ENABLED=true to run it. Nothing was done.");
    process.exit(0);
  }
  const databaseUrl = process.env.EXPORT_DATABASE_URL || process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("Set EXPORT_DATABASE_URL (or DATABASE_URL). Nothing was done.");
    process.exit(1);
  }
  const outRoot = process.env.EXPORT_DIR || path.join(ROOT, "exports", "monthly");
  runExport({ databaseUrl, outRoot, dryRun: process.env.EXPORT_DRY_RUN === "true" })
    .then(({ outDir, manifest }) => {
      const n = Object.values(manifest.tables).filter((t) => !t.skipped).length;
      console.log(`Done. ${n} tables, ${Object.keys(manifest.tenants).length} customers/orgs. Folder: ${outDir}`);
    })
    .catch((e) => {
      console.error("Export failed:", e.message);
      process.exit(1);
    });
}
