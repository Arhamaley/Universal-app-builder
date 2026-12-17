import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getConfiguredAdminAccessKey,
  isAdminAuthorized,
  verifyAdminAccessKey,
} from "@/lib/auth/admin";
import { getActiveSession } from "@/lib/auth/request-context";
import { getSessionCookieOptions } from "@/lib/auth/session";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const UnlockSchema = z.object({
  accessKey: z.string().trim().min(1, "Enter the Admin Access Key.").max(256),
});

export async function GET() {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const isAdmin = await isAdminAuthorized(session);
  return NextResponse.json({
    authenticated: true,
    email: session.email,
    name: session.name,
    isAdmin,
    keyConfigured: Boolean(getConfiguredAdminAccessKey()),
  });
}

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rate = checkRateLimit(
    `admin-auth:${session.userId}:${getClientIp(request)}`,
    6,
    60_000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  if (!getConfiguredAdminAccessKey()) {
    return NextResponse.json(
      { error: "ADMIN_ACCESS_KEY is not configured on the server." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = UnlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid Admin Access Key." },
      { status: 400 },
    );
  }

  if (!verifyAdminAccessKey(parsed.data.accessKey)) {
    return NextResponse.json({ error: "Invalid Admin Access Key." }, { status: 403 });
  }

  const token = createAdminSessionToken(session.userId, session.email);
  const response = NextResponse.json({ ok: true, isAdmin: true });
  response.cookies.set(
    ADMIN_COOKIE_NAME,
    token,
    getSessionCookieOptions(60 * 60 * 12),
  );
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true, isAdmin: false });
  response.cookies.set(ADMIN_COOKIE_NAME, "", getSessionCookieOptions(0));
  return response;
}
