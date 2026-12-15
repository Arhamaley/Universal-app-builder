import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth/request-context";
import {
  looksLikeExternalAppUrl,
  requireProWorkspaceResponse,
} from "@/lib/billing/gate";
import { cloneAppIntoProject } from "@/lib/projects/service";
import { checkRateLimit } from "@/lib/security/rate-limit";

export const maxDuration = 60;

const CloneAppBodySchema = z.object({
  appTarget: z.string().trim().min(2, "Enter an app name, preset, or URL.").max(2048),
  presetId: z.string().trim().max(80).optional(),
  customInstruction: z.string().trim().max(1000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rate = checkRateLimit(`clone:${session.workspaceId}`, 10, 60_000);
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

  const parsed = CloneAppBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid app clone input." },
      { status: 400 },
    );
  }

  try {
    if (looksLikeExternalAppUrl(parsed.data.appTarget)) {
      const proGate = await requireProWorkspaceResponse(
        session.workspaceId,
        session.role,
        "External App URL cloning",
      );
      if (proGate) return proGate;
    }

    const result = await cloneAppIntoProject(
      id,
      parsed.data.appTarget,
      session.workspaceId,
      session.role,
      undefined,
      session.userId,
      {
        presetId: parsed.data.presetId,
        customInstruction: parsed.data.customInstruction,
      },
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to clone app.";
    const status = message.startsWith("Forbidden")
      ? 403
      : message.includes("not found")
        ? 404
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
