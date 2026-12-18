"use client";

import { useState } from "react";
import {
  Check,
  CreditCard,
  Crown,
  Loader2,
  Lock,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  detectCardBrand,
  digitsOnly,
  formatCardNumberInput,
  formatExpiryInput,
  isValidLuhn,
  parseAndValidateExpiry,
  type PaymentMethodType,
  type PaymentReceiptInput,
} from "@/lib/billing/payment";
import type { BillingCheckoutAction } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

export const SAVED_PAYMENT_STORAGE_KEY = "uab_saved_payment_method";

interface PaymentCheckoutModalProps {
  open: boolean;
  initialAction: BillingCheckoutAction;
  featureContext?: string;
  defaultEmail?: string;
  onClose: () => void;
  onSuccess: (payload: {
    action: BillingCheckoutAction;
    planTier: string;
    creditBalance: number;
    payment: PaymentReceiptInput;
  }) => void;
}

const CHECKOUT_OPTIONS: readonly {
  action: BillingCheckoutAction;
  title: string;
  price: string;
  period: string;
  credits: string;
  badge?: string;
}[] = [
  {
    action: "upgrade_pro_monthly",
    title: "Pro Monthly",
    price: "$10.00",
    period: "/ month",
    credits: "+500 Pro credits",
  },
  {
    action: "upgrade_pro_semiannual",
    title: "Pro 6 Months",
    price: "$50.00",
    period: "/ 6 months",
    credits: "+3,000 Pro credits",
    badge: "Save $10",
  },
];

export function PaymentCheckoutModal({
  open,
  initialAction,
  featureContext,
  defaultEmail = "",
  onClose,
  onSuccess,
}: PaymentCheckoutModalProps) {
  const [selectedAction, setSelectedAction] =
    useState<BillingCheckoutAction>(initialAction);
  const [method, setMethod] = useState<PaymentMethodType>("card");

  const [holderName, setHolderName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [billingEmail, setBillingEmail] = useState(defaultEmail);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isTopUp = selectedAction === "topup_100";
  const activeItem = isTopUp
    ? {
        title: "+100 AI Credit Top-Up",
        price: "$5.00",
        period: "one-time",
        credits: "+100 credits",
      }
    : (CHECKOUT_OPTIONS.find((o) => o.action === selectedAction) ?? CHECKOUT_OPTIONS[0]);

  const cardDigits = digitsOnly(cardNumber);
  const cardBrand = detectCardBrand(cardDigits);

  function fillTestCard() {
    setMethod("card");
    setHolderName("Demo Founder");
    setCardNumber("4242 4242 4242 4242");
    setExpiry("12/28");
    setCvc("424");
    if (!billingEmail.trim()) {
      setBillingEmail("founder@universalapp.dev");
    }
    setError(null);
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    let paymentPayload: PaymentReceiptInput;

    if (method === "card") {
      if (holderName.trim().length < 2) {
        setError("Enter the cardholder name.");
        return;
      }
      if (!isValidLuhn(cardDigits)) {
        setError("Enter a valid credit or debit card number.");
        return;
      }
      const exp = parseAndValidateExpiry(expiry);
      if (!exp.valid) {
        setError("Enter a valid future expiry date (MM/YY).");
        return;
      }
      const cvcDigits = digitsOnly(cvc);
      if (cvcDigits.length < 3 || cvcDigits.length > 4) {
        setError("Enter a valid 3- or 4-digit CVC.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail.trim())) {
        setError("Enter a valid receipt email address.");
        return;
      }

      paymentPayload = {
        method: "card",
        brand: cardBrand,
        last4: cardDigits.slice(-4),
        expMonth: exp.expMonth,
        expYear: exp.expYear,
        holderName: holderName.trim(),
        billingEmail: billingEmail.trim(),
      };
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail.trim())) {
        setError("Enter your PayPal email address.");
        return;
      }
      paymentPayload = {
        method: "paypal",
        billingEmail: billingEmail.trim(),
      };
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: selectedAction,
          payment: paymentPayload,
        }),
      });
      const json = (await res.json()) as {
        checkoutUrl?: string;
        workspace?: { planTier: string };
        creditBalance?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Payment failed. Please verify your details.");
        return;
      }
      if (json.checkoutUrl) {
        window.location.assign(json.checkoutUrl);
        return;
      }

      try {
        localStorage.setItem(SAVED_PAYMENT_STORAGE_KEY, JSON.stringify(paymentPayload));
      } catch {
        // Ignore storage errors
      }

      onSuccess({
        action: selectedAction,
        planTier: json.workspace?.planTier ?? "pro",
        creditBalance: json.creditBalance ?? 500,
        payment: paymentPayload,
      });
    } catch {
      setError("Network error while processing payment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Complete Pro Payment"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl animate-enter-up my-auto"
      >
        <div className="h-1 w-full bg-blue-600 dark:bg-blue-500" />

        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 rounded-full">
                <Crown className="w-3 h-3" />
                Secure Payment Checkout
              </div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
                {featureContext ? `Pay to unlock ${featureContext}` : `Complete Purchase — ${activeItem.title}`}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payment checkout"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Plan Selector (Monthly $10 vs 6-Month $50) */}
          {!isTopUp && (
            <div className="grid grid-cols-2 gap-2.5">
              {CHECKOUT_OPTIONS.map((opt) => {
                const active = selectedAction === opt.action;
                return (
                  <button
                    key={opt.action}
                    type="button"
                    onClick={() => setSelectedAction(opt.action)}
                    className={cn(
                      "relative rounded-xl border p-3 text-left transition cursor-pointer",
                      active
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-600/15"
                        : "border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:border-slate-300 dark:hover:border-zinc-700",
                    )}
                  >
                    {opt.badge && (
                      <span className="absolute -top-2 right-2.5 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-600 text-white">
                        {opt.badge}
                      </span>
                    )}
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      <span>{opt.title}</span>
                      {active && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                    </div>
                    <div className="mt-1 text-base font-bold text-slate-900 dark:text-zinc-100">
                      {opt.price}{" "}
                      <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                        {opt.period}
                      </span>
                    </div>
                    <div className="text-[10px] text-blue-700 dark:text-blue-300 font-medium mt-0.5">
                      {opt.credits}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Payment Method Switcher */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 w-full sm:w-56">
                <button
                  type="button"
                  onClick={() => {
                    setMethod("card");
                    setError(null);
                  }}
                  className={cn(
                    "py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition",
                    method === "card"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-500 dark:text-zinc-400",
                  )}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Card
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod("paypal");
                    setError(null);
                  }}
                  className={cn(
                    "py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition",
                    method === "paypal"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                      : "text-slate-500 dark:text-zinc-400",
                  )}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  PayPal
                </button>
              </div>

              <button
                type="button"
                onClick={fillTestCard}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Use Test Card (4242)
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-3">
              {method === "card" ? (
                <>
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-zinc-300">
                      Cardholder Name
                    </span>
                    <input
                      type="text"
                      required
                      value={holderName}
                      onChange={(e) => setHolderName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                    />
                  </label>

                  <label className="block space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700 dark:text-zinc-300">
                        Card Number
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                        {cardBrand}
                      </span>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-zinc-300">
                        Expiry (MM/YY)
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={expiry}
                        onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                        placeholder="12/28"
                        className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-zinc-300">
                        CVC
                      </span>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        value={cvc}
                        onChange={(e) => setCvc(digitsOnly(e.target.value).slice(0, 4))}
                        placeholder="424"
                        className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                      />
                    </label>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3 text-xs text-slate-600 dark:text-zinc-400">
                  Authorize your PayPal account email below to complete the {activeItem.price} Pro checkout.
                </div>
              )}

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-zinc-300">
                  {method === "paypal" ? "PayPal Email" : "Receipt Email"}
                </span>
                <input
                  type="email"
                  required
                  value={billingEmail}
                  onChange={(e) => setBillingEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                />
              </label>

              {error && (
                <p className="text-xs rounded-lg px-3 py-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300">
                  {error}
                </p>
              )}

              <div className="rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-zinc-400">
                  Total due ({activeItem.credits})
                </span>
                <span className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {activeItem.price}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                {submitting ? "Processing Payment..." : `Pay ${activeItem.price} Now`}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 dark:text-zinc-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Only masked card brand &amp; last 4 digits are saved to billing receipts.</span>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
