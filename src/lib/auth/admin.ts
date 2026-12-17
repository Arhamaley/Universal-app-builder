import crypto from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "uab_admin_session";
const DEFAULT_DEV_ADMIN_KEY = "uab-local-admin-2026";
const DEFAULT_DEV_SECRET = "uab-local-dev-session-secret-change-in-prod";

interface AdminTokenPayload {
  userId: string;
  email: string;
  exp: number;
}

function getSigningSecret(): string {
  const configured =
    process.env.SESSION_SECRET?.trim() ||
    process.env.ADMIN_ACCESS_KEY?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET or ADMIN_ACCESS_KEY must be configured in production.");
  }
  return DEFAULT_DEV_SECRET;
}

export function getAdminAllowlistEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function getConfiguredAdminAccessKey(): string {
  const envKey = process.env.ADMIN_ACCESS_KEY?.trim();
  if (envKey) return envKey;
  if (process.env.NODE_ENV !== "production") {
    return DEFAULT_DEV_ADMIN_KEY;
  }
  return "";
}

export function verifyAdminAccessKey(candidate: string): boolean {
  const expected = getConfiguredAdminAccessKey();
  const trimmed = candidate.trim();
  if (!expected || !trimmed) return false;

  const expectedDigest = crypto.createHash("sha256").update(expected).digest();
  const candidateDigest = crypto.createHash("sha256").update(trimmed).digest();
  return crypto.timingSafeEqual(expectedDigest, candidateDigest);
}

export function createAdminSessionToken(
  userId: string,
  email: string,
  ttlSeconds = 60 * 60 * 12,
): string {
  const payload: AdminTokenPayload = {
    userId,
    email: email.toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null,
  expectedUserId: string,
): boolean {
  if (!token || !token.includes(".")) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return false;

  let expectedSig: string;
  try {
    expectedSig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(encoded)
      .digest("base64url");
  } catch {
    return false;
  }

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return false;
  }

  try {
    const raw = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<AdminTokenPayload>;
    if (
      typeof raw.userId !== "string" ||
      raw.userId !== expectedUserId ||
      typeof raw.exp !== "number" ||
      raw.exp < Math.floor(Date.now() / 1000)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks whether the current authenticated user is authorized for Admin Panel endpoints:
 * either their verified email is in ADMIN_EMAILS or they hold a valid HMAC-signed admin session cookie.
 */
export async function isAdminAuthorized(
  session: { userId: string; email: string } | null,
): Promise<boolean> {
  if (!session) return false;
  if (getAdminAllowlistEmails().includes(session.email.toLowerCase())) {
    return true;
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token, session.userId);
}
