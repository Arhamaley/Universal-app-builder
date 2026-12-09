import { cookies } from "next/headers";
import {
  getServerSession,
  type SessionPayload,
} from "@/lib/auth/session";
import { DEFAULT_WORKSPACE_ID } from "@/lib/projects/service";

export const LOGGED_OUT_COOKIE_NAME = "uab_logged_out";

export interface ActiveSession {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  role: SessionPayload["role"];
  isDefaultDemo: boolean;
}

/**
 * Resolves the active session from the signed HTTP-only cookie.
 * Falls back to the default local demo owner on first visit unless explicitly signed out.
 */
export async function getActiveSession(): Promise<ActiveSession | null> {
  const cookieStore = await cookies();
  const loggedOut = cookieStore.get(LOGGED_OUT_COOKIE_NAME)?.value === "1";
  if (loggedOut) {
    return null;
  }

  const verified = await getServerSession();
  if (verified) {
    return {
      userId: verified.userId,
      email: verified.email,
      name: verified.name,
      workspaceId: verified.workspaceId,
      role: verified.role,
      isDefaultDemo: false,
    };
  }

  return {
    userId: "user_demo_founder",
    email: "founder@universalapp.dev",
    name: "Demo Founder",
    workspaceId: DEFAULT_WORKSPACE_ID,
    role: "owner",
    isDefaultDemo: true,
  };
}
