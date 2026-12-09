import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth/request-context";
import { remixPublicProject } from "@/lib/projects/service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const result = await remixPublicProject(
      id,
      session.workspaceId,
      session.role,
      session.userId,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to remix project.";
    const status = message.startsWith("Forbidden")
      ? 403
      : message.includes("not found")
        ? 404
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
