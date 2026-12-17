import { NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/auth/admin";
import { getActiveSession } from "@/lib/auth/request-context";
import {
  getActiveGeminiModel,
  isGeminiConfigured,
  isPostgresConfigured,
} from "@/lib/db/config";
import { getPrismaClient } from "@/lib/db/prisma";

export async function GET() {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (!(await isAdminAuthorized(session))) {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }

  const databaseConfigured = isPostgresConfigured();
  const aiConfigured = isGeminiConfigured();
  let databaseConnected = false;

  let stats = {
    users: 0,
    workspaces: 0,
    projects: 0,
    versions: 0,
    aiRuns: 0,
    auditLogs: 0,
  };

  let users: Array<{
    id: string;
    name: string;
    email: string;
    planTier: string;
    creditBalance: number;
    projectCount: number;
    createdAt: string;
  }> = [];

  let auditLogs: Array<{
    id: string;
    action: string;
    summary: string;
    actorEmail: string;
    workspaceName: string;
    createdAt: string;
  }> = [];

  if (databaseConfigured) {
    try {
      const prisma = getPrismaClient();
      await prisma.$queryRaw`SELECT 1`;
      databaseConnected = true;

      const [
        usersCount,
        workspacesCount,
        projectsCount,
        versionsCount,
        aiRunsCount,
        auditLogsCount,
        userRows,
        logRows,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.workspace.count(),
        prisma.project.count({ where: { deletedAt: null } }),
        prisma.projectVersion.count(),
        prisma.aiRun.count(),
        prisma.auditLog.count(),
        prisma.user.findMany({
          orderBy: { createdAt: "desc" },
          take: 30,
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            ownedWorkspaces: {
              take: 1,
              select: {
                id: true,
                planTier: true,
                creditEntries: { select: { delta: true } },
                _count: { select: { projects: true } },
              },
            },
          },
        }),
        prisma.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 40,
          select: {
            id: true,
            action: true,
            summary: true,
            createdAt: true,
            actor: { select: { email: true } },
            workspace: { select: { name: true } },
          },
        }),
      ]);

      stats = {
        users: usersCount,
        workspaces: workspacesCount,
        projects: projectsCount,
        versions: versionsCount,
        aiRuns: aiRunsCount,
        auditLogs: auditLogsCount,
      };

      users = userRows.map((u) => {
        const ws = u.ownedWorkspaces[0];
        const balance = (ws?.creditEntries ?? []).reduce((sum, e) => sum + e.delta, 0);
        return {
          id: u.id,
          name: u.name ?? "User",
          email: u.email,
          planTier: ws?.planTier ?? "free",
          creditBalance: balance,
          projectCount: ws?._count.projects ?? 0,
          createdAt: u.createdAt.toISOString(),
        };
      });

      auditLogs = logRows.map((log) => ({
        id: log.id,
        action: log.action,
        summary: log.summary ?? "",
        actorEmail: log.actor?.email ?? "system",
        workspaceName: log.workspace.name,
        createdAt: log.createdAt.toISOString(),
      }));
    } catch {
      databaseConnected = false;
    }
  }

  return NextResponse.json({
    health: {
      storageMode: databaseConfigured ? "postgres" : "local_json",
      databaseConfigured,
      databaseConnected,
      aiMode: aiConfigured ? "gemini" : "local_engine",
      aiConfigured,
      aiModel: aiConfigured ? getActiveGeminiModel() : "local-builder-v2",
    },
    stats,
    users,
    auditLogs,
  });
}
