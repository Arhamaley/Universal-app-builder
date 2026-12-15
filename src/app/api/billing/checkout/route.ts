import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth/request-context";
import { applyBillingAction } from "@/lib/projects/service";
import { checkRateLimit } from "@/lib/security/rate-limit";

const BillingCheckoutSchema = z.object({
  action: z.enum([
    "topup_100",
    "upgrade_pro",
    "upgrade_pro_monthly",
    "upgrade_pro_semiannual",
  ]),
});

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rate = checkRateLimit(`billing:${session.workspaceId}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = BillingCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid billing action." }, { status: 400 });
  }

  try {
    const result = await applyBillingAction(
      parsed.data.action,
      session.workspaceId,
      session.role,
      session.userId,
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Billing action failed.";
    const status = message.startsWith("Forbidden") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
