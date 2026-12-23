#!/usr/bin/env bash
# Stops the THRIVE test copy app and its local test database.
set -uo pipefail
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
for p in .testcopy.pid .testcopy-db.pid; do
  if [ -f "$HERE/$p" ]; then
    PID="$(cat "$HERE/$p" 2>/dev/null || true)"
    [ -n "${PID:-}" ] && kill "$PID" 2>/dev/null && echo "Stopped PID $PID ($p)."
    rm -f "$HERE/$p"
  fi
done
echo "Test copy stopped. Local test data stays in .testcopy-db (gitignored)."
