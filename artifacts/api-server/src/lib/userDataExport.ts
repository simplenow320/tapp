// "Export my data": collects ONLY the signed-in user's own rows.
//
// How it decides what is "yours": the user's own row in the users table, plus
// every row in any table whose owner column (for example user_id) equals your
// id. Nothing is matched by name, email or anything a user can type.
// Passwords, tokens and other secrets are left out by column name.
// Read only: runs in a READ ONLY transaction.

type Queryable = {
  connect(): Promise<{
    query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
    release(): void;
  }>;
};

export type UserExportConfig = {
  app: string;
  usersTable: string;
  usersIdColumn: string;
  ownerColumns: string[];
  excludeTables?: string[];
  schema?: string;
  maxRowsPerTable?: number;
};

const SECRET_COLUMN =
  /(^|_)(password|passwd|password_hash|hashed_password|secret|api_key|apikey|private_key|access_token|refresh_token|reset_token|verification_token|otp|totp_secret|mfa_secret|stripe_customer_id|stripe_subscription_id|code_verifier|code_challenge)(_|$)|_hash$|token$|^code$/i;
const ALWAYS_SKIP = [
  "session", "sessions", "user_sessions", "__drizzle_migrations",
  "oauth_codes", "email_login_codes", "verification_codes", "password_reset_tokens", "password_resets",
];
const qi = (id: string) => `"${id.replace(/"/g, '""')}"`;

function clean(row: Record<string, unknown>, drop: string[]) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) if (!drop.includes(k)) out[k] = v;
  return out;
}

// Extra "this belongs to you" links worked out by the route from your own rows,
// for example your artist profile id, so rows keyed by artist_id come along too.
// `table` (optional): rows of that table whose id is in `ids` are yours as well.
export type OwnedIds = { columns: string[]; ids: Array<string | number>; table?: string };

export async function collectUserData(
  pool: Queryable,
  userId: string | number,
  cfg: UserExportConfig,
  extras: OwnedIds[] = [],
) {
  if (userId === null || userId === undefined || String(userId) === "") throw new Error("no user");
  const schema = cfg.schema || "public";
  const limit = cfg.maxRowsPerTable ?? 50000;
  const skip = new Set([...ALWAYS_SKIP, ...(cfg.excludeTables || [])]);
  const client = await pool.connect();
  try {
    await client.query("BEGIN TRANSACTION READ ONLY");
    const { rows: cols } = await client.query(
      `select c.table_name, c.column_name
         from information_schema.columns c
         join information_schema.tables t
           on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
        where c.table_schema = $1
        order by c.table_name, c.ordinal_position`,
      [schema],
    );
    const tables = new Map<string, string[]>();
    for (const r of cols) {
      if (!tables.has(r.table_name)) tables.set(r.table_name, []);
      tables.get(r.table_name)!.push(r.column_name);
    }
    const result: Record<string, unknown[]> = {};
    const counts: Record<string, number> = {};
    const uid = String(userId);
    for (const [table, columns] of tables) {
      if (skip.has(table)) continue;
      const drop = columns.filter((c) => SECRET_COLUMN.test(c));
      const conds: string[] = [];
      const params: unknown[] = [];
      const own = table === cfg.usersTable ? [cfg.usersIdColumn] : cfg.ownerColumns.filter((c) => columns.includes(c));
      if (own.length) {
        params.push(uid);
        for (const c of own) conds.push(`${qi(c)}::text = $1`);
      }
      for (const x of extras) {
        const ids = x.ids.map(String).filter((v) => v !== "");
        if (ids.length === 0) continue;
        const cs = x.columns.filter((c) => columns.includes(c));
        if (x.table === table && columns.includes("id")) cs.push("id");
        if (cs.length === 0) continue;
        params.push(ids);
        for (const c of cs) conds.push(`${qi(c)}::text = any($${params.length}::text[])`);
      }
      if (conds.length === 0) continue;
      const sql = `select * from ${qi(schema)}.${qi(table)} where ${conds.join(" or ")} limit ${Number(limit)}`;
      const { rows } = await client.query(sql, params);
      if (rows.length === 0) continue;
      result[table] = rows.map((r) => clean(r, drop));
      counts[table] = rows.length;
    }
    await client.query("ROLLBACK");
    return {
      app: cfg.app,
      exportedAt: new Date().toISOString(),
      userId: uid,
      note: "This file holds the data saved under your account. Passwords and security keys are never included.",
      counts,
      tables: result,
    };
  } catch (e) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw e;
  } finally {
    client.release();
  }
}

// Small guard so one account cannot hammer the export (1 per minute).
const lastRun = new Map<string, number>();
export function exportAllowed(userId: string | number, now = Date.now()) {
  const k = String(userId);
  const prev = lastRun.get(k) || 0;
  if (now - prev < 60_000) return false;
  lastRun.set(k, now);
  return true;
}

export function sendUserExport(res: any, data: unknown, app: string) {
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${app}-my-data-${day}.json"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(JSON.stringify(data, null, 2));
}
