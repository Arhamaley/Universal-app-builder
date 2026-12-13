import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth/request-context";
import { runProjectAiPrompt } from "@/lib/projects/service";
import { checkRateLimit } from "@/lib/security/rate-limit";

export const maxDuration = 60;

const GenerateBodySchema = z.object({
  prompt: z.string().trim().min(3, "Describe what you want to build or change.").max(4000),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const rate = checkRateLimit(`ai:${session.workspaceId}`, 20, 60_000);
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

  const parsed = GenerateBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid prompt." },
      { status: 400 },
    );
  }

  try {
    const result = await runProjectAiPrompt(
      id,
      parsed.data.prompt,
      session.workspaceId,
      session.role,
      undefined,
      session.userId,
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed.";
    const status = message.startsWith("Forbidden")
      ? 403
      : message.includes("Insufficient credits")
        ? 402
        : message.includes("not found")
          ? 404
          : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
