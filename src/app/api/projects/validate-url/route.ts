import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthorized } from "@/lib/auth/admin";
import { getActiveSession } from "@/lib/auth/request-context";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { validateExternalCloneUrl } from "@/lib/security/ssrf";

const ValidateUrlRequestSchema = z.object({
  url: z.string().trim().min(1, "Please provide a URL to validate.").max(2048),
});

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!(await isAdminAuthorized(session))) {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }

  const rate = checkRateLimit(
    `validate-url:${session.workspaceId}:${getClientIp(request)}`,
    30,
    60_000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = ValidateUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 },
    );
  }

  const check = validateExternalCloneUrl(parsed.data.url);
  if (!check.valid) {
    return NextResponse.json({ valid: false, error: check.reason }, { status: 400 });
  }

  return NextResponse.json({
    valid: true,
    normalizedUrl: check.normalizedUrl,
  });
}
