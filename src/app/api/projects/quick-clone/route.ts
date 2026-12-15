import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth/request-context";
import {
  looksLikeExternalAppUrl,
  requireProWorkspaceResponse,
} from "@/lib/billing/gate";
import { executeAppClone, executeWebsiteClone } from "@/lib/cloner/clone-runner";
import { createProject, saveProjectSnapshot } from "@/lib/projects/service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { assertWorkspacePermission } from "@/lib/security/rbac";

export const maxDuration = 60;

const QuickCloneSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("website"),
    url: z.string().trim().min(1, "Paste a website URL to clone.").max(2048),
    mode: z.enum(["ai", "blueprint"]).optional(),
    customInstruction: z.string().trim().max(1000).optional(),
    name: z.string().trim().min(2).max(80).optional(),
  }),
  z.object({
    kind: z.literal("app"),
    appTarget: z.string().trim().min(2, "Choose or describe an app to clone.").max(2048),
    presetId: z.string().trim().max(80).optional(),
    customInstruction: z.string().trim().max(1000).optional(),
    name: z.string().trim().min(2).max(80).optional(),
  }),
]);

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    assertWorkspacePermission(session.role, "project:create");
    assertWorkspacePermission(session.role, "project:edit");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Forbidden.";
    return NextResponse.json({ error: message }, { status: 403 });
  }

  const rate = checkRateLimit(`clone:${session.workspaceId}`, 12, 60_000);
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

  const parsed = QuickCloneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid clone request." },
      { status: 400 },
    );
  }

  try {
    if (
      parsed.data.kind === "website" &&
      (parsed.data.mode ?? "ai") !== "blueprint"
    ) {
      const proGate = await requireProWorkspaceResponse(
        session.workspaceId,
        session.role,
        "AI Full Replica website cloning",
      );
      if (proGate) return proGate;
    }

    if (
      parsed.data.kind === "app" &&
      looksLikeExternalAppUrl(parsed.data.appTarget)
    ) {
      const proGate = await requireProWorkspaceResponse(
        session.workspaceId,
        session.role,
        "External App URL cloning",
      );
      if (proGate) return proGate;
    }

    const cloned =
      parsed.data.kind === "website"
        ? await executeWebsiteClone(parsed.data.url, {
            mode: parsed.data.mode,
            customInstruction: parsed.data.customInstruction,
          })
        : await executeAppClone(parsed.data.appTarget, {
            presetId: parsed.data.presetId,
            customInstruction: parsed.data.customInstruction,
          });

    const projectName =
      parsed.data.name ||
      cloned.sourceTitle.slice(0, 64) ||
      (parsed.data.kind === "website" ? "Cloned Website" : "Cloned App");

    const created = await createProject(
      {
        name: projectName,
        description: cloned.summary,
        framework: "static_html",
      },
      session.workspaceId,
      session.role,
      undefined,
      session.userId,
    );

    const saved = await saveProjectSnapshot(
      created.project.id,
      cloned.summary,
      cloned.files,
      session.workspaceId,
      session.role,
      undefined,
      session.userId,
    );

    return NextResponse.json(
      {
        project: saved.project,
        creditBalance: saved.creditBalance,
        sourceTitle: cloned.sourceTitle,
        mode: cloned.mode,
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Clone failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
