// tapp test-copy local database launcher.
// Starts a throwaway local Postgres using the embedded-postgres package.
// Zero cost, offline, never touches any live or cloud database.
// Stays in the foreground holding the server; stop it with SIGINT/SIGTERM
// (the setup script runs it in the background and records its PID).
import EmbeddedPostgres from "embedded-postgres";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const DATA_DIR = process.env.TESTCOPY_DB_DIR || path.join(ROOT, ".testcopy-db");
const PORT = Number(process.env.TESTCOPY_DB_PORT || 55434);
const USER = "testcopy";
const PASSWORD = "testcopy";
const DB_NAME = "tapp_testcopy";

mkdirSync(DATA_DIR, { recursive: true });

const pg = new EmbeddedPostgres({
  databaseDir: DATA_DIR,
  user: USER,
  password: PASSWORD,
  port: PORT,
  persistent: true,
});

let initialised = false;
try {
  await pg.initialise();
  initialised = true;
} catch {
  // Already initialised from an earlier run; just start it.
}
await pg.start();
if (initialised) {
  try {
    await pg.createDatabase(DB_NAME);
  } catch {
    // database already exists
  }
}

console.log(
  `DB_READY postgresql://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DB_NAME}`,
);

const shutdown = async () => {
  try {
    await pg.stop();
  } catch {}
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
// Keep the process alive so it holds the Postgres child process.
setInterval(() => {}, 1 << 30);
