import crypto from "node:crypto";
import { cookies } from "next/headers";
import { WorkspaceRoleSchema, type WorkspaceRole } from "@/lib/validation/project";

export const SESSION_COOKIE_NAME = "uab_session";
const DEFAULT_DEV_SECRET = "uab-local-dev-session-secret-change-in-prod";
const MIN_PROD_SECRET_LENGTH = 32;

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  role: WorkspaceRole;
  isDemo?: boolean;
  exp: number;
}

function getSessionSecret(): string {
  const configured =
    process.env.SESSION_SECRET?.trim() || process.env.CLERK_SECRET_KEY?.trim();
  if (configured) {
    if (process.env.NODE_ENV === "production" && configured.length < MIN_PROD_SECRET_LENGTH) {
      throw new Error("SESSION_SECRET must be at least 32 characters in production.");
    }
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured in production.");
  }
  return DEFAULT_DEV_SECRET;
}

export function getSessionCookieOptions(maxAgeSeconds = 60 * 60 * 24 * 7) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

function fromBase64Url(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function signData(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
}

/**
 * Creates an HMAC-SHA256 signed session token safe to store in an HTTP-only cookie.
 */
export function createSessionToken(
  payload: Omit<SessionPayload, "exp">,
  ttlSeconds = 60 * 60 * 24 * 7,
): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = toBase64Url(JSON.stringify(fullPayload));
  const signature = signData(encoded);
  return `${encoded}.${signature}`;
}

/**
 * Verifies signature, payload schema, and expiration of a session token; returns null if invalid or tampered.
 */
export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signData(encoded);
  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const raw = JSON.parse(fromBase64Url(encoded)) as Partial<SessionPayload>;
    if (
      typeof raw.userId !== "string" ||
      raw.userId.length === 0 ||
      typeof raw.email !== "string" ||
      raw.email.length === 0 ||
      typeof raw.name !== "string" ||
      typeof raw.workspaceId !== "string" ||
      raw.workspaceId.length === 0 ||
      typeof raw.exp !== "number" ||
      !Number.isFinite(raw.exp)
    ) {
      return null;
    }

    const roleCheck = WorkspaceRoleSchema.safeParse(raw.role);
    if (!roleCheck.success) return null;

    if (raw.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      userId: raw.userId,
      email: raw.email,
      name: raw.name,
      workspaceId: raw.workspaceId,
      role: roleCheck.data,
      isDemo: raw.isDemo === true,
      exp: raw.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Reads the verified session from HTTP-only cookies in Server Components and Route Handlers.
 */
export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}
