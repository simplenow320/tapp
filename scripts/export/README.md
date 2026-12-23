# Data export (tapp)

Two things live here. Both are read only. Neither one ever deletes anything.

## 1. Monthly export (OFF by default)

`scripts/export/monthly-export` writes one CSV per table plus a `manifest.json`
into a new dated folder. Multi-tenant by project, so `by-tenant/<project id>/` holds each project's rows (tables with `project_id`, plus the `projects` row itself).

It does nothing unless `MONTHLY_EXPORT_ENABLED=true` is set.

```bash
MONTHLY_EXPORT_ENABLED=true \
EXPORT_DATABASE_URL="<read-only database address, from your secrets>" \
EXPORT_DIR=/path/to/exports \
scripts/export/monthly-export
```

| Setting | What it does |
| --- | --- |
| `MONTHLY_EXPORT_ENABLED` | Must be `true` or the script exits and does nothing. |
| `EXPORT_DATABASE_URL` | Database to read. Falls back to `DATABASE_URL`. Best: a read-only database user. |
| `EXPORT_DIR` | Where dated folders go. Default `./exports/monthly` (git ignored). |
| `EXPORT_TENANT_COLUMN` | Overrides the per-customer column in `export.config.json`. |
| `EXPORT_DRY_RUN=true` | Lists what would be exported. Writes nothing. |

What you get:

```
<EXPORT_DIR>/<date-time>/
  manifest.json          tables, row counts, columns, sha256 per file
  all/<table>.csv        every row
  by-tenant/<id>/<table>.csv   only that customer's rows (multi-tenant apps)
```

Safety rules built in:
- One `READ ONLY` snapshot transaction. The database is never written to.
- Never overwrites or deletes a folder. Each run makes a new one. Clean up old ones by hand.
- Passwords, keys, tokens and login sessions are left out (listed in `manifest.json` under `excludedColumns`).
- Secrets come only from environment variables. Nothing is stored in this folder.
- CSV values are written as stored. Open them in a text editor or import them, do not double click unknown CSVs in Excel.

### Running it on a schedule

Pick one. All of them stay off until a person turns them on.

**Replit Scheduled Deployment**: command `bash scripts/export/monthly-export`, schedule
`0 7 1 * *` (07:00 UTC on the 1st), secrets `MONTHLY_EXPORT_ENABLED=true`,
`EXPORT_DATABASE_URL`, `EXPORT_DIR`. Send `EXPORT_DIR` to storage that is kept
(a mounted bucket or a synced folder), not the deployment's temporary disk.

**cron on a server or Mac**:

```cron
0 7 1 * * cd /path/to/repo && set -a && . /secure/path/export.env && set +a && scripts/export/monthly-export >> /var/log/monthly-export.log 2>&1
```

Keep `export.env` readable only by you (`chmod 600`).

## 2. "Export my data" (self-serve)

Signed-in users download their own data at `GET /api/account/export` (JSON file): their account, billing status, memberships and activity, plus the full content of every project they own (fields, drafts, domains, snapshots, invites). Password hashes, API key hashes, Stripe ids and invite/session tokens are left out. One export per minute per user. Code: `artifacts/api-server/src/routes/account-export.ts`.

## Tests

Local test database only (the test refuses anything that is not localhost):

```bash
EXPORT_TEST_DATABASE_URL=postgresql://user:pass@127.0.0.1:5432/testdb node scripts/export/test-export.mjs
```

The test builds a throwaway schema with two fake users, checks that each user's
export has only their rows and no secrets, checks the monthly export (CSV,
manifest, per-customer folders, read only, off by default), then removes the
throwaway schema.
