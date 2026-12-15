import { NextResponse } from "next/server";
import { isProPlanTier } from "@/lib/billing/plans";
import { getWorkspaceOverview } from "@/lib/projects/service";
import type { WorkspaceRole } from "@/lib/validation/project";

/**
 * Verifies that a workspace is on an active Pro plan ($10/mo or $50/6mo)
 * before allowing access to Pro-only endpoints. Returns null when allowed,
 * or a uniform HTTP 403 JSON response when restricted.
 */
export async function requireProWorkspaceResponse(
  workspaceId: string,
  role: WorkspaceRole,
  featureLabel: string,
): Promise<NextResponse | null> {
  const overview = await getWorkspaceOverview(workspaceId, role);
  if (isProPlanTier(overview.workspace.planTier)) {
    return null;
  }

  return NextResponse.json(
    {
      error: `${featureLabel} is a Pro feature. Upgrade to Pro ($10/month or $50/6 months) in Credits & Plan to unlock it.`,
      code: "PRO_REQUIRED",
    },
    { status: 403 },
  );
}

export function looksLikeExternalAppUrl(rawTarget: string): boolean {
  const trimmed = rawTarget.trim();
  return (
    /^https?:\/\//i.test(trimmed) ||
    (/^[a-z0-9-]+(\.[a-z0-9-]+)+\/?.*$/i.test(trimmed) && !trimmed.includes(" "))
  );
}
