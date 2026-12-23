#!/usr/bin/env bash
# tapp TEST COPY setup. Runs tapp on THIS computer only, against a throwaway
# LOCAL Postgres (embedded-postgres), with fake users. Never points at live
# tapp. Email, Google, Stripe billing and object storage stay off.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$HERE"
say(){ printf "\n\033[1m%s\033[0m\n" "$*"; }
DB_PORT="${TESTCOPY_DB_PORT:-55434}"
APP_PORT="${TESTCOPY_APP_PORT:-8097}"
export TESTCOPY_DB_PORT="$DB_PORT" TESTCOPY_APP_PORT="$APP_PORT"

say "1/8  Checking Node"
if ! command -v node >/dev/null 2>&1; then echo "Install Node 20+ from https://nodejs.org."; exit 1; fi
NV=$(node -p "process.versions.node.split('.')[0]")
if [ "$NV" -lt 20 ]; then echo "Node $NV too old. Install Node 20+."; exit 1; fi
echo "Node $(node -v) is good."
PNPM="npx -y pnpm@10"

say "2/8  Installing packages (a few minutes the first time)"
CI=true $PNPM install --filter "@workspace/api-server..." --filter "@workspace/db" >/dev/null 2>&1 || CI=true $PNPM install >/dev/null 2>&1
( cd scripts/test-copy && npm install --no-audit --no-fund >/dev/null 2>&1 )

say "3/8  Writing .env.testcopy (random secrets, outside services off)"
node scripts/test-copy/make-env.mjs
set -a; . "$HERE/.env.testcopy"; set +a

say "4/8  Starting the local test database"
if [ ! -f "$HERE/.testcopy-db.pid" ] || ! kill -0 "$(cat "$HERE/.testcopy-db.pid" 2>/dev/null)" 2>/dev/null; then
  nohup node scripts/test-copy/db-server.mjs < /dev/null > "$HERE/testcopy-db.log" 2>&1 &
  echo $! > "$HERE/.testcopy-db.pid"
fi
for i in $(seq 1 60); do grep -q "DB_READY" "$HERE/testcopy-db.log" 2>/dev/null && break; sleep 1; done
grep -q "DB_READY" "$HERE/testcopy-db.log" || { echo "Database did not start:"; tail -20 "$HERE/testcopy-db.log"; exit 1; }
echo "Local database is up on port $DB_PORT."

say "5/8  Building the empty test schema"
( cd lib/db && DATABASE_URL="$DATABASE_URL" npx drizzle-kit push --force --config ./drizzle.config.ts )

say "6/8  Building tapp"
( cd artifacts/api-server && node ./build.mjs >/dev/null )

say "7/8  Starting the test copy"
( cd artifacts/api-server && nohup env $(grep -v '^#' "$HERE/.env.testcopy" | xargs) node --enable-source-maps ./dist/index.mjs < /dev/null > "$HERE/testcopy.log" 2>&1 & echo $! > "$HERE/.testcopy.pid" )
for i in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$APP_PORT/api/healthz" && break; sleep 1; done
curl -sf -o /dev/null "http://127.0.0.1:$APP_PORT/api/healthz" || { echo "It did not start:"; tail -25 "$HERE/testcopy.log"; exit 1; }
echo "tapp test copy is healthy on port $APP_PORT."

say "8/8  Creating fake test users"
if [ ! -f "$HERE/test-accounts.txt" ]; then node scripts/test-copy/seed-users.mjs; else echo "test-accounts.txt already exists, keeping it."; fi

cat <<DONE

==============================================================
 tapp TEST COPY IS RUNNING:  http://localhost:$APP_PORT
 Fake users only. Email, Google, Stripe and storage are off.
 Test logins are in test-accounts.txt (private, this folder).
 To stop it:   bash scripts/test-copy/stop.sh
==============================================================
DONE
