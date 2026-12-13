import { NextResponse } from "next/server";
import { z } from "zod";
import { generateChatReply } from "@/lib/ai/chatbot";
import { getActiveSession } from "@/lib/auth/request-context";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export const maxDuration = 60;

const ChatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(3000),
      }),
    )
    .min(1)
    .max(20),
  projectContext: z
    .object({
      projectName: z.string().max(120).optional(),
      activeVersionNumber: z.number().int().min(1).optional(),
      filePaths: z.array(z.string().max(120)).max(20).optional(),
      currentPage: z.string().max(120).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required. Sign in to use AI Chatbot." },
      { status: 401 },
    );
  }

  const clientIp = getClientIp(request);
  const rate = checkRateLimit(
    `chat:${session.workspaceId}:${session.userId}:${clientIp}`,
    20,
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

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid chat request." },
      { status: 400 },
    );
  }

  try {
    const result = await generateChatReply(
      parsed.data.messages,
      parsed.data.projectContext,
    );
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Unable to process chat message right now." },
      { status: 500 },
    );
  }
}
