import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, LOGGED_OUT_COOKIE_NAME } from "@/lib/auth/request-context";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import {
  authenticateUserAccount,
  createWorkspace,
  DEFAULT_WORKSPACE_ID,
  listWorkspaces,
  registerUserAccount,
  resolveUserWorkspaceSwitch,
} from "@/lib/projects/service";
import { checkRateLimit } from "@/lib/security/rate-limit";

const DEMO_PRESETS = {
  owner: {
    userId: "user_demo_founder",
    email: "founder@universalapp.dev",
    name: "Demo Founder",
    role: "owner" as const,
  },
  editor: {
    userId: "user_demo_editor",
    email: "editor@universalapp.dev",
    name: "Team Editor",
    role: "editor" as const,
  },
  viewer: {
    userId: "user_demo_viewer",
    email: "viewer@universalapp.dev",
    name: "Stakeholder Viewer",
    role: "viewer" as const,
  },
};

const SessionMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    name: z.string().trim().min(2, "Name must be at least 2 characters.").max(60),
    email: z.string().trim().email("Enter a valid email address."),
    password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  }),
  z.object({
    action: z.literal("signin"),
    email: z.string().trim().email("Enter a valid email address."),
    password: z.string().min(1, "Password is required.").max(128),
  }),
  z.object({
    action: z.literal("switch_workspace"),
    workspaceId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("create_workspace"),
    workspaceName: z.string().trim().min(2, "Workspace name is too short.").max(50),
  }),
  z.object({
    action: z.literal("demo_access"),
    preset: z.enum(["owner", "editor", "viewer"]),
    workspaceId: z.string().trim().min(1).default(DEFAULT_WORKSPACE_ID),
  }),
]);

export async function GET() {
  const [session, workspaces] = await Promise.all([
    getActiveSession(),
    listWorkspaces(),
  ]);
  return NextResponse.json({
    authenticated: Boolean(session),
    demoEnabled: process.env.ALLOW_DEMO_AUTH !== "false",
    session,
    workspaces,
  });
}

export async function POST(request: Request) {
  const rate = checkRateLimit("auth:session", 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many authentication attempts. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = SessionMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid session request." },
      { status: 400 },
    );
  }

  try {
    const data = parsed.data;
    let nextPayload: {
      userId: string;
      email: string;
      name: string;
      workspaceId: string;
      role: "owner" | "admin" | "editor" | "viewer";
    };

    if (data.action === "register") {
      nextPayload = await registerUserAccount({
        name: data.name,
        email: data.email,
        password: data.password,
      });
    } else if (data.action === "signin") {
      nextPayload = await authenticateUserAccount({
        email: data.email,
        password: data.password,
      });
    } else if (data.action === "switch_workspace") {
      const current = await getActiveSession();
      if (!current) {
        return NextResponse.json({ error: "Authentication required." }, { status: 401 });
      }
      const resolved = await resolveUserWorkspaceSwitch(current.email, data.workspaceId);
      nextPayload = {
        userId: current.userId,
        email: current.email,
        name: current.name,
        workspaceId: resolved.workspaceId,
        role: resolved.role,
      };
    } else if (data.action === "create_workspace") {
      const current = await getActiveSession();
      if (!current) {
        return NextResponse.json({ error: "Authentication required." }, { status: 401 });
      }
      const createdWs = await createWorkspace(data.workspaceName, current.userId);
      nextPayload = {
        userId: current.userId,
        email: current.email,
        name: current.name,
        workspaceId: createdWs.id,
        role: "owner",
      };
    } else {
      if (process.env.ALLOW_DEMO_AUTH === "false") {
        return NextResponse.json({ error: "Demo access is disabled." }, { status: 403 });
      }
      const workspaces = await listWorkspaces();
      const validWs = workspaces.find((ws) => ws.id === data.workspaceId);
      if (!validWs) {
        return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
      }
      const preset = DEMO_PRESETS[data.preset];
      nextPayload = {
        userId: preset.userId,
        email: preset.email,
        name: preset.name,
        workspaceId: validWs.id,
        role: preset.role,
      };
    }

    const token = createSessionToken(nextPayload);
    const response = NextResponse.json({
      authenticated: true,
      session: nextPayload,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    response.cookies.delete(LOGGED_OUT_COOKIE_NAME);
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Authentication failed.";
    const status = message.startsWith("Forbidden")
      ? 403
      : message.includes("Invalid email or password")
        ? 401
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(SESSION_COOKIE_NAME);
  response.cookies.set(LOGGED_OUT_COOKIE_NAME, "1", getSessionCookieOptions());
  return response;
}
