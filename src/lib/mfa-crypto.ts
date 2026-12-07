import crypto from "crypto";
import { generateSecret, generateURI, verify as verifyTotp } from "otplib";

function getEncryptionKey(): Buffer {
  const hex = process.env.MFA_ENCRYPTION_KEY;
  if (!hex || !/^[a-f0-9]{64}$/i.test(hex)) {
    throw new Error("MFA_ENCRYPTION_KEY must be 32 random bytes encoded as 64 hex characters.");
  }
  return Buffer.from(hex, "hex");
}

export function encryptTotpSecret(secret: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    secretCiphertext: ciphertext.toString("base64url"),
    secretIv: iv.toString("base64url"),
    secretAuthTag: authTag.toString("base64url"),
  };
}

export function decryptTotpSecret(input: {
  secretCiphertext: string;
  secretIv: string;
  secretAuthTag: string;
}): string {
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(input.secretIv, "base64url")
  );
  decipher.setAuthTag(Buffer.from(input.secretAuthTag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(input.secretCiphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function createTotpSecret() {
  return generateSecret({ length: 32 });
}

export function createTotpProvisioningUri(secret: string, account: string) {
  return generateURI({
    issuer: "SCENTSABAD",
    label: account,
    secret,
    algorithm: "sha1",
    digits: 6,
    period: 30,
  });
}

export async function verifyFreshTotp(input: {
  secret: string;
  token: string;
  lastAcceptedStep?: number | null;
}) {
  if (!/^\d{6}$/.test(input.token)) return { valid: false, step: null };
  const result = await verifyTotp({
    secret: input.secret,
    token: input.token,
    epochTolerance: [30, 0],
    algorithm: "sha1",
    digits: 6,
    period: 30,
  });
  if (!result.valid) return { valid: false, step: null };
  const nowStep = Math.floor(Date.now() / 30000);
  const delta = typeof result.delta === "number" ? result.delta : 0;
  const acceptedStep = nowStep + delta;
  if (
    input.lastAcceptedStep !== undefined &&
    input.lastAcceptedStep !== null &&
    acceptedStep <= input.lastAcceptedStep
  ) {
    return { valid: false, step: null };
  }
  return { valid: true, step: acceptedStep };
}

export function generateRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const raw = crypto.randomBytes(8).toString("hex").toUpperCase();
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  });
}

export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[^a-z0-9]/gi, "").toUpperCase();
}

export function hashRecoveryCode(code: string): string {
  return crypto.createHash("sha256").update(normalizeRecoveryCode(code)).digest("hex");
}
