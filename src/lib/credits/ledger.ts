export type CreditReason = "monthly_grant" | "ai_run" | "top_up" | "refund";

export interface CreditEntry {
  delta: number;
  reason: CreditReason;
}

/**
 * Calculates the current credit balance from an immutable ledger of entries.
 */
export function calculateCreditBalance(entries: readonly CreditEntry[]): number {
  return entries.reduce((total, entry) => total + entry.delta, 0);
}

/**
 * Checks whether a workspace has enough credits before running an AI operation.
 */
export function canSpendCredits(currentBalance: number, cost: number): boolean {
  if (cost <= 0) return true;
  return currentBalance >= cost;
}

/**
 * Computes the next ledger entry for an AI generation run, throwing if funds are insufficient.
 */
export function buildAiChargeEntry(currentBalance: number, cost: number): CreditEntry {
  if (!Number.isInteger(cost) || cost <= 0) {
    throw new Error("AI credit cost must be a positive integer.");
  }
  if (!canSpendCredits(currentBalance, cost)) {
    throw new Error("Insufficient credits for this AI generation.");
  }
  return {
    delta: -cost,
    reason: "ai_run",
  };
}
