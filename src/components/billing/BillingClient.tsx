"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Coins,
  CreditCard,
  Crown,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  PaymentCheckoutModal,
  SAVED_PAYMENT_STORAGE_KEY,
} from "@/components/billing/PaymentCheckoutModal";
import { TopNav } from "@/components/layout/TopNav";
import { AnimatedBackdrop } from "@/components/theme/AnimatedBackdrop";
import { formatPaymentSummary, type PaymentReceiptInput } from "@/lib/billing/payment";
import {
  formatPlanLabel,
  isProPlanTier,
  PLAN_CATALOG,
  type BillingCheckoutAction,
} from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

interface LedgerItem {
  id: string;
  delta: number;
  reason: string;
  createdAt: string;
}

interface AuditItem {
  id: string;
  action: string;
  summary: string;
  createdAt: string;
}

interface OverviewData {
  workspace: { id: string; name: string; planTier: string };
  creditBalance: number;
  creditLedger: LedgerItem[];
  auditLogs: AuditItem[];
  session: { role: string; name: string; email?: string };
}

export function BillingClient() {
  const router = useRouter();
  const [data, setData] = useState<OverviewData | null>(null);
  const [checkoutAction, setCheckoutAction] = useState<BillingCheckoutAction | null>(null);
  const [savedPayment, setSavedPayment] = useState<PaymentReceiptInput | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const refreshOverview = useCallback(async () => {
    const res = await fetch("/api/projects");
    if (res.status === 401) {
      router.replace("/login");
      return;
    }
    if (res.ok) {
      setData((await res.json()) as OverviewData);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = localStorage.getItem(SAVED_PAYMENT_STORAGE_KEY);
        if (raw) {
          setSavedPayment(JSON.parse(raw) as PaymentReceiptInput);
        }
      } catch {
        // Ignore invalid cached payment summary
      }
    });

    fetch("/api/projects")
      .then(async (res) => {
        if (!active) return null;
        if (res.status === 401) {
          router.replace("/login");
          return null;
        }
        return res.ok ? ((await res.json()) as OverviewData) : null;
      })
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSignOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.replace("/login");
  }

  const planTier = data?.workspace.planTier ?? "free";
  const isPro = isProPlanTier(planTier);

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      <AnimatedBackdrop />

      <div className="relative z-20">
        <TopNav
          activePath="/billing"
          creditBalance={data?.creditBalance}
          planTier={data?.workspace.planTier}
          userName={data?.session.name}
          onSignOut={handleSignOut}
        />
      </div>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8 animate-enter-up">
        {/* Top Status & Credit Banner */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-5 shadow-sm">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium flex-wrap">
              <span
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-semibold",
                  isPro
                    ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                    : "bg-slate-100 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300",
                )}
              >
                <Crown className="w-3 h-3" />
                {formatPlanLabel(planTier)}
              </span>
              {isPro && (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  All Pro features unlocked
                </span>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
              Plans, Pro Payment &amp; Credits
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Pay securely via Credit/Debit Card or PayPal for AI Full Replica cloning, external App URL cloning, and ZIP exports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full md:w-auto shrink-0">
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-4 py-2.5 flex-1 sm:flex-initial">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-zinc-500 font-semibold">
                Credit Balance
              </div>
              <div className="text-lg font-semibold flex items-center gap-1.5 text-slate-900 dark:text-zinc-100 mt-0.5">
                <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                {data ? `${data.creditBalance}` : "..."}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setCheckoutAction("topup_100");
              }}
              className="px-4 py-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer transition"
            >
              +100 Credits ($5)
            </button>
          </div>
        </section>

        {/* Payment Method Strip */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4 text-slate-700 dark:text-zinc-200" />
            </div>
            <div>
              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                Payment Method:{" "}
                {savedPayment ? formatPaymentSummary(savedPayment) : "Not configured yet"}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                {savedPayment && savedPayment.method === "card"
                  ? `Expires ${savedPayment.expMonth}/${savedPayment.expYear} · ${savedPayment.billingEmail}`
                  : savedPayment
                    ? `Receipt email: ${savedPayment.billingEmail}`
                    : "Supports Visa, Mastercard, Amex, or PayPal at checkout."}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCheckoutAction("upgrade_pro_monthly")}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 hover:border-blue-600 text-slate-700 dark:text-zinc-200 cursor-pointer transition self-start sm:self-auto"
          >
            {savedPayment ? "Update & Pay" : "Add Payment Method"}
          </button>
        </section>

        {feedback && (
          <p
            className={cn(
              "text-xs rounded-xl px-4 py-3 border font-medium",
              feedback.type === "ok"
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300",
            )}
          >
            {feedback.text}
          </p>
        )}

        {/* Pricing Plans Grid */}
        <section aria-label="Subscription plans" className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PLAN_CATALOG.map((plan) => {
            const isCurrent = planTier === plan.id;
            const isSemiannual = plan.id === "pro_6m";
            const isMonthly = plan.id === "pro";

            return (
              <div
                key={plan.id}
                className={cn(
                  "relative overflow-hidden rounded-2xl border bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md p-6 flex flex-col justify-between gap-6 shadow-sm transition-all duration-200",
                  isSemiannual
                    ? "border-blue-600 dark:border-blue-500 ring-2 ring-blue-600/15 shadow-lg"
                    : isMonthly
                      ? "border-slate-300 dark:border-zinc-700"
                      : "border-slate-200 dark:border-zinc-800",
                )}
              >
                {isSemiannual && (
                  <div className="absolute top-0 inset-x-0 h-1 bg-blue-600 dark:bg-blue-500" />
                )}

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {plan.name}
                    </span>
                    {plan.badge ? (
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-600 text-white">
                        {plan.badge}
                      </span>
                    ) : isCurrent ? (
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                        Active
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
                      {plan.priceLabel}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-zinc-400">
                      / {plan.cadenceLabel}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                    {plan.summary}
                  </p>

                  <ul className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-slate-700 dark:text-zinc-300"
                      >
                        <Check
                          className={cn(
                            "w-3.5 h-3.5 mt-0.5 shrink-0",
                            plan.id === "free"
                              ? "text-slate-400 dark:text-zinc-500"
                              : "text-blue-600 dark:text-blue-400",
                          )}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.action ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setCheckoutAction(plan.action!);
                    }}
                    className={cn(
                      "w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer",
                      isSemiannual
                        ? "bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                        : "bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-zinc-950",
                    )}
                  >
                    {isSemiannual ? (
                      <Zap className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {isCurrent
                      ? `Renew ${plan.name} (${plan.priceLabel})`
                      : isSemiannual
                        ? "Pay $50 · Pro 6 Months"
                        : "Pay $10 · Pro Monthly"}
                  </button>
                ) : (
                  <div className="w-full py-2.5 px-4 rounded-xl text-xs font-medium text-center border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400">
                    {isCurrent ? "Current Starter Plan" : "Included Free Tier"}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Ledger & Audit History */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md p-5 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Credit History
            </h2>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(data?.creditLedger ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-zinc-800 last:border-0"
                >
                  <span className="font-mono text-slate-700 dark:text-zinc-300">{entry.reason}</span>
                  <span
                    className={
                      entry.delta >= 0
                        ? "text-emerald-700 dark:text-emerald-400 font-medium"
                        : "text-rose-600 dark:text-rose-400 font-medium"
                    }
                  >
                    {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md p-5 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Payment Receipts
            </h2>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(data?.auditLogs ?? [])
                .filter((log) => log.action.startsWith("billing."))
                .map((log) => (
                  <div
                    key={log.id}
                    className="text-xs py-2 border-b border-slate-100 dark:border-zinc-800 last:border-0"
                  >
                    <span className="text-slate-700 dark:text-zinc-300">{log.summary}</span>
                  </div>
                ))}
              {(data?.auditLogs ?? []).filter((log) => log.action.startsWith("billing.")).length === 0 && (
                <p className="text-xs text-slate-500 dark:text-zinc-400 py-2">
                  No payment receipts recorded yet.
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      {checkoutAction && (
        <PaymentCheckoutModal
          key={checkoutAction}
          open
          initialAction={checkoutAction}
          defaultEmail={data?.session.email ?? ""}
          onClose={() => setCheckoutAction(null)}
          onSuccess={async ({ action, payment }) => {
            setSavedPayment(payment);
            setCheckoutAction(null);
            await refreshOverview();
            if (action === "upgrade_pro_semiannual") {
              setFeedback({
                type: "ok",
                text: `Payment succeeded via ${formatPaymentSummary(payment)} — Pro 6-Month Pass ($50) activated with +3,000 credits!`,
              });
            } else if (action === "upgrade_pro_monthly" || action === "upgrade_pro") {
              setFeedback({
                type: "ok",
                text: `Payment succeeded via ${formatPaymentSummary(payment)} — Pro Monthly ($10/mo) activated with +500 credits!`,
              });
            } else {
              setFeedback({
                type: "ok",
                text: `Payment succeeded via ${formatPaymentSummary(payment)} — +100 credits added.`,
              });
            }
          }}
        />
      )}
    </div>
  );
}
