import crypto from "crypto";
import * as argon2 from "argon2";

export const ARGON2ID_OPTIONS: argon2.HashOptions = {
  type: argon2.argon2id,
  // OWASP minimum Argon2id floor. Benchmark and raise for the deployed hardware.
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
};

const DUMMY_HASH_PROMISE = argon2.hash(
  "constant-time-dummy-password-never-use-for-login",
  ARGON2ID_OPTIONS
);

function verifyLegacyScrypt(password: string, stored: string): boolean {
  const [salt, digest, extra] = stored.split(":");
  if (!salt || !digest || extra !== undefined || !/^[a-f0-9]{128}$/i.test(digest)) return false;
  try {
    const expected = Buffer.from(digest, "hex");
    const actual = crypto.scryptSync(password, salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2ID_OPTIONS);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (storedHash.startsWith("$argon2id$")) {
    try { return await argon2.verify(storedHash, password); } catch { return false; }
  }
  return verifyLegacyScrypt(password, storedHash);
}

export async function verifyPasswordConstantTime(
  password: string,
  storedHash?: string | null
): Promise<boolean> {
  if (!storedHash) {
    try { await argon2.verify(await DUMMY_HASH_PROMISE, password); } catch { /* equalize missing-account timing */ }
    return false;
  }
  return verifyPassword(password, storedHash);
}

export function isArgon2idHash(hash: string): boolean {
  return hash.startsWith("$argon2id$v=19$");
}

export function needsPasswordRehash(hash: string): boolean {
  if (!isArgon2idHash(hash)) return true;
  try { return argon2.needsRehash(hash, ARGON2ID_OPTIONS); } catch { return true; }
}

export function randomOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeEqualString(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
