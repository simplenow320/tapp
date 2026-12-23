import crypto from "crypto";
import { promisify } from "util";

const scryptAsync = promisify<string | Buffer, Buffer, number, Buffer>(
  crypto.scrypt as never,
);

const SCRYPT_KEYLEN = 64;
const SCRYPT_SALT_BYTES = 16;
const WRAPPED_PREFIX = "scrypt-sha256$";

/** The old fast hash: sha256(password + SESSION_SECRET). Kept only to verify old accounts. */
function legacyDigest(password: string): Buffer {
  const secret = process.env.SESSION_SECRET ?? "";
  return crypto.createHash("sha256").update(password + secret).digest();
}

/** True for a stored value still in the old fast SHA-256 format. */
export function isLegacyHash(stored: string | null | undefined): boolean {
  return !!stored && /^[0-9a-f]{64}$/.test(stored);
}

/**
 * Wrap an old fast SHA-256 hash in scrypt, without knowing the password.
 * Format: scrypt-sha256$<saltHex>$<hashHex>, where hash = scrypt(legacyHex).
 * Lets every old account get a slow hash at rest right away, instead of
 * waiting for each person to log in again.
 */
export async function wrapLegacyHash(legacyHex: string): Promise<string> {
  if (!isLegacyHash(legacyHex)) throw new Error("not a legacy hash");
  const salt = crypto.randomBytes(SCRYPT_SALT_BYTES);
  const derived = await scryptAsync(legacyHex, salt, SCRYPT_KEYLEN);
  return `${WRAPPED_PREFIX}${salt.toString("hex")}$${derived.toString("hex")}`;
}

/**
 * Hash a password using scrypt.
 * Format: scrypt$<saltHex>$<hashHex>
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SCRYPT_SALT_BYTES);
  const derived = await scryptAsync(password, salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

/**
 * Verify a password against a modern scrypt hash, a wrapped legacy hash, or a
 * legacy SHA-256 hash.
 *
 * Legacy format: 64-char lowercase hex (output of `sha256(password + SESSION_SECRET)`).
 * If a legacy hash matches, callers should rehash and persist the upgraded value.
 *
 * Always uses constant-time comparison.
 */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<{ ok: boolean; needsRehash: boolean }> {
  if (!stored) return { ok: false, needsRehash: false };

  if (stored.startsWith("scrypt$")) {
    const parts = stored.split("$");
    if (parts.length !== 3) return { ok: false, needsRehash: false };
    const salt = Buffer.from(parts[1], "hex");
    const expected = Buffer.from(parts[2], "hex");
    const derived = await scryptAsync(password, salt, expected.length);
    if (derived.length !== expected.length) return { ok: false, needsRehash: false };
    const ok = crypto.timingSafeEqual(derived, expected);
    return { ok, needsRehash: false };
  }

  // Legacy SHA-256 hash that has been wrapped in scrypt at rest (see
  // wrapLegacyHash). Verify by rebuilding the legacy digest, then scrypt.
  if (stored.startsWith(WRAPPED_PREFIX)) {
    const parts = stored.split("$");
    if (parts.length !== 3) return { ok: false, needsRehash: false };
    const salt = Buffer.from(parts[1], "hex");
    const expected = Buffer.from(parts[2], "hex");
    const legacyHex = legacyDigest(password).toString("hex");
    const derived = await scryptAsync(legacyHex, salt, expected.length);
    if (derived.length !== expected.length) return { ok: false, needsRehash: false };
    const ok = crypto.timingSafeEqual(derived, expected);
    // Upgrade to a plain scrypt hash of the real password on next login.
    return { ok, needsRehash: ok };
  }

  // Legacy SHA-256 + SESSION_SECRET pepper
  if (/^[0-9a-f]{64}$/.test(stored)) {
    const candidate = legacyDigest(password);
    const expected = Buffer.from(stored, "hex");
    if (candidate.length !== expected.length) return { ok: false, needsRehash: false };
    const ok = crypto.timingSafeEqual(candidate, expected);
    return { ok, needsRehash: ok };
  }

  return { ok: false, needsRehash: false };
}
