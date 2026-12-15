export type PlanTier = "free" | "pro" | "pro_6m";

export type BillingCheckoutAction =
  | "topup_100"
  | "upgrade_pro"
  | "upgrade_pro_monthly"
  | "upgrade_pro_semiannual";

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  priceLabel: string;
  cadenceLabel: string;
  amountUsd: number;
  includedCredits: number;
  badge?: string;
  summary: string;
  features: readonly string[];
  action?: BillingCheckoutAction;
}

export const PLAN_CATALOG: readonly PlanDefinition[] = [
  {
    id: "free",
    name: "Starter",
    priceLabel: "$0",
    cadenceLabel: "forever",
    amountUsd: 0,
    includedCredits: 100,
    summary: "Everything you need to prototype apps & websites.",
    features: [
      "100 starter AI credits",
      "Prompt-based App & Website generation",
      "Fast Structure website URL cloning",
      "Curated App Presets & live preview",
    ],
  },
  {
    id: "pro",
    name: "Pro Monthly",
    priceLabel: "$10",
    cadenceLabel: "per month",
    amountUsd: 10,
    includedCredits: 500,
    summary: "Full-power AI website & app cloning plus source export.",
    features: [
      "500 Pro credits included immediately",
      "AI Full Replica website URL cloning",
      "Custom App URL cloning from any link",
      "Full ZIP source code export (HTML/CSS/JS)",
      "Priority Flash Lite model routing",
    ],
    action: "upgrade_pro_monthly",
  },
  {
    id: "pro_6m",
    name: "Pro 6-Month Pass",
    priceLabel: "$50",
    cadenceLabel: "for 6 months",
    amountUsd: 50,
    includedCredits: 3000,
    badge: "Save $10 (17% Off)",
    summary: "Best value for creators — $8.33/mo billed semi-annually.",
    features: [
      "3,000 Pro credits (6 × 500 monthly grant)",
      "All Pro features unlocked for 6 months",
      "AI Full Replica website & external App URL clones",
      "Unlimited full project ZIP downloads",
      "Priority generation & version history",
    ],
    action: "upgrade_pro_semiannual",
  },
];

export const PRO_FEATURE_LIST = [
  "AI Full Replica website cloning",
  "Custom external App URL cloning",
  "Full project ZIP code export",
  "500 monthly / 3,000 semi-annual credits",
] as const;

export function isProPlanTier(planTier: string | undefined | null): boolean {
  return planTier === "pro" || planTier === "pro_6m";
}

export function formatPlanLabel(planTier: string | undefined | null): string {
  if (planTier === "pro_6m") return "Pro (6 Months)";
  if (planTier === "pro") return "Pro Monthly";
  return "Starter (Free)";
}
