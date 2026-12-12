import { cookies } from "next/headers";
import {
  getServerSession,
  type SessionPayload,
} from "@/lib/auth/session";
import {
  DEFAULT_WORKSPACE_ID,
  resolveUserWorkspaceSwitch,
} from "@/lib/projects/service";

export const LOGGED_OUT_COOKIE_NAME = "uab_logged_out";

export interface ActiveSession {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  role: SessionPayload["role"];
  isDemo?: boolean;
}

/**
 * Resolves the active session strictly from the HMAC-signed HTTP-only cookie.
 * Never grants unauthenticated callers automatic workspace access.
 * Non-demo accounts are re-verified against live workspace membership on every request.
 */
export async function getActiveSession(): Promise<ActiveSession | null> {
  const cookieStore = await cookies();
  const loggedOut = cookieStore.get(LOGGED_OUT_COOKIE_NAME)?.value === "1";
  if (loggedOut) {
    return null;
  }

  const verified = await getServerSession();
  if (!verified) {
    return null;
  }

  if (verified.isDemo) {
    if (
      process.env.ALLOW_DEMO_AUTH === "false" ||
      verified.workspaceId !== DEFAULT_WORKSPACE_ID
    ) {
      return null;
    }
    return {
      userId: verified.userId,
      email: verified.email,
      name: verified.name,
      workspaceId: DEFAULT_WORKSPACE_ID,
      role: verified.role,
      isDemo: true,
    };
  }

  try {
    const resolved = await resolveUserWorkspaceSwitch(
      verified.email,
      verified.workspaceId,
    );
    return {
      userId: verified.userId,
      email: verified.email,
      name: verified.name,
      workspaceId: resolved.workspaceId,
      role: resolved.role,
      isDemo: false,
    };
  } catch {
    return null;
  }
}
