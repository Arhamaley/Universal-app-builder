import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth/request-context";
import { PaymentReceiptSchema } from "@/lib/billing/payment";
import { applyBillingAction } from "@/lib/projects/service";
import { checkRateLimit } from "@/lib/security/rate-limit";

const BillingCheckoutSchema = z.object({
  action: z.enum([
    "topup_100",
    "upgrade_pro",
    "upgrade_pro_monthly",
    "upgrade_pro_semiannual",
  ]),
  payment: PaymentReceiptSchema,
});

const STRIPE_LINE_ITEM_MAP = {
  topup_100: { name: "Universal App Builder — 100 Credits Pack", cents: 500 },
  upgrade_pro: { name: "Universal App Builder Pro Monthly", cents: 1000 },
  upgrade_pro_monthly: { name: "Universal App Builder Pro Monthly", cents: 1000 },
  upgrade_pro_semiannual: { name: "Universal App Builder Pro (6-Month Pass)", cents: 5000 },
} as const;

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
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Please provide a valid payment method before checking out.",
      },
      { status: 400 },
    );
  }

  // Optional live Stripe Checkout integration when STRIPE_SECRET_KEY is configured
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (stripeKey && request.headers.get("x-checkout-provider") === "stripe") {
    try {
      const origin = new URL(request.url).origin;
      const item = STRIPE_LINE_ITEM_MAP[parsed.data.action];
      const params = new URLSearchParams({
        mode: "payment",
        success_url: `${origin}/billing?checkout=success`,
        cancel_url: `${origin}/billing?checkout=canceled`,
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": "usd",
        "line_items[0][price_data][unit_amount]": String(item.cents),
        "line_items[0][price_data][product_data][name]": item.name,
        "metadata[workspaceId]": session.workspaceId,
        "metadata[action]": parsed.data.action,
      });
      const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });
      const stripeJson = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !stripeJson.url) {
        return NextResponse.json(
          { error: stripeJson.error?.message ?? "Stripe session creation failed." },
          { status: 400 },
        );
      }
      return NextResponse.json({ checkoutUrl: stripeJson.url });
    } catch {
      return NextResponse.json({ error: "Unable to reach Stripe Checkout." }, { status: 502 });
    }
  }

  try {
    const result = await applyBillingAction(
      parsed.data.action,
      session.workspaceId,
      session.role,
      session.userId,
      undefined,
      parsed.data.payment,
    );
    return NextResponse.json({ ...result, payment: parsed.data.payment });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Billing action failed.";
    const status = message.startsWith("Forbidden") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
