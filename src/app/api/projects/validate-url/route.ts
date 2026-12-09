import { NextResponse } from "next/server";
import { z } from "zod";
import { validateExternalCloneUrl } from "@/lib/security/ssrf";

const ValidateUrlRequestSchema = z.object({
  url: z.string().trim().min(1, "Please provide a URL to validate.").max(2048),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = ValidateUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 },
    );
  }

  const check = validateExternalCloneUrl(parsed.data.url);
  if (!check.valid) {
    return NextResponse.json({ valid: false, error: check.reason }, { status: 400 });
  }

  return NextResponse.json({
    valid: true,
    normalizedUrl: check.normalizedUrl,
  });
}
