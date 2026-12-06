import crypto from "crypto";

const KEY_LENGTH = 64;

/**
 * Generates a salted scrypt hash in the format `saltHex:derivedHex`.
 */
export function hashPassword(plainText: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plainText, salt, KEY_LENGTH).toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored `saltHex:derivedHex` scrypt hash
 * in constant time.
 */
export function verifyPassword(
  plainText: string,
  storedHash: string | null | undefined
): boolean {
  if (!plainText || !storedHash || !storedHash.includes(":")) {
    return false;
  }

  const [salt, originalHex] = storedHash.split(":");
  if (!salt || !originalHex) return false;

  try {
    const derived = crypto.scryptSync(plainText, salt, KEY_LENGTH);
    const original = Buffer.from(originalHex, "hex");
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

/**
 * Constant-time string equality check for environment master keys.
 */
export function verifyMasterKey(
  input: string,
  expected: string | null | undefined
): boolean {
  if (!input || !expected) return false;
  const a = Buffer.from(input, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
