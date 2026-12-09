import { NextResponse } from "next/server";
import {
  getActiveGeminiModel,
  isGeminiConfigured,
  isPostgresConfigured,
} from "@/lib/db/config";
import { getPrismaClient } from "@/lib/db/prisma";

export async function GET() {
  const databaseConfigured = isPostgresConfigured();
  let databaseConnected = false;
  let databaseError: string | undefined;

  if (databaseConfigured) {
    try {
      const prisma = getPrismaClient();
      await prisma.$queryRaw`SELECT 1`;
      databaseConnected = true;
    } catch (error) {
      databaseError =
        error instanceof Error ? error.message : "Database connection failed.";
    }
  }

  const aiConfigured = isGeminiConfigured();

  return NextResponse.json({
    status: "ok",
    service: "universal-app-builder",
    storageMode: databaseConfigured ? "postgres" : "local_json",
    databaseConfigured,
    databaseConnected,
    databaseError,
    aiMode: aiConfigured ? "gemini" : "local_engine",
    aiConfigured,
    aiModel: aiConfigured ? getActiveGeminiModel() : "local-builder-v1",
  });
}
