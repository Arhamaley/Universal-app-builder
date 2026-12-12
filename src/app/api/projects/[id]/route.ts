import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth/request-context";
import {
  deleteProject,
  getProjectById,
  restoreProjectVersion,
  saveProjectSnapshot,
  setProjectVisibility,
} from "@/lib/projects/service";
import { ProjectFileSchema } from "@/lib/validation/project";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const PatchProjectSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_snapshot"),
    summary: z.string().trim().min(1).max(160),
    files: z.array(ProjectFileSchema).min(1).max(30),
  }),
  z.object({
    action: z.literal("restore_version"),
    versionNumber: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("set_visibility"),
    visibility: z.enum(["private", "public"]),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const result = await getProjectById(id, session.workspaceId, session.role);
    return NextResponse.json({ ...result, session });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Project not found.";
    const status = message.startsWith("Forbidden") ? 403 : 404;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rate = checkRateLimit(
    `projects:patch:${session.workspaceId}:${getClientIp(request)}`,
    40,
    60_000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = PatchProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 },
    );
  }

  try {
    if (parsed.data.action === "save_snapshot") {
      const result = await saveProjectSnapshot(
        id,
        parsed.data.summary,
        parsed.data.files,
        session.workspaceId,
        session.role,
        undefined,
        session.userId,
      );
      return NextResponse.json(result);
    }

    if (parsed.data.action === "set_visibility") {
      const result = await setProjectVisibility(
        id,
        parsed.data.visibility,
        session.workspaceId,
        session.role,
        undefined,
        session.userId,
      );
      return NextResponse.json(result);
    }

    const result = await restoreProjectVersion(
      id,
      parsed.data.versionNumber,
      session.workspaceId,
      session.role,
      undefined,
      session.userId,
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update project.";
    const status = message.startsWith("Forbidden")
      ? 403
      : message.includes("not found")
        ? 404
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const result = await deleteProject(
      id,
      session.workspaceId,
      session.role,
      undefined,
      session.userId,
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete project.";
    const status = message.startsWith("Forbidden")
      ? 403
      : message.includes("not found")
        ? 404
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
