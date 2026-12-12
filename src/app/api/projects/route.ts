import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth/request-context";
import {
  createProject,
  getWorkspaceOverview,
} from "@/lib/projects/service";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { CreateProjectInputSchema } from "@/lib/validation/project";

export async function GET() {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const overview = await getWorkspaceOverview(
      session.workspaceId,
      session.role,
      undefined,
      session.email,
    );
    return NextResponse.json({ ...overview, session });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load projects.";
    const status = message.startsWith("Forbidden") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rate = checkRateLimit(
    `projects:create:${session.workspaceId}:${getClientIp(request)}`,
    30,
    60_000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = CreateProjectInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid project input." },
      { status: 400 },
    );
  }

  try {
    const result = await createProject(
      parsed.data,
      session.workspaceId,
      session.role,
      undefined,
      session.userId,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create project.";
    const status = message.startsWith("Forbidden") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
