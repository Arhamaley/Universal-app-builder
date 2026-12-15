import crypto from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { generateProjectFiles } from "@/lib/ai/generator";
import { formatPaymentSummary, type PaymentReceiptInput } from "@/lib/billing/payment";
import { dummyVerifyPassword, hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  executeAppClone,
  executeWebsiteClone,
  type AppCloneOptions,
  type WebsiteCloneOptions,
} from "@/lib/cloner/clone-runner";
import { buildAiChargeEntry, canSpendCredits } from "@/lib/credits/ledger";
import type {
  AiRunRecord,
  AuditLogRecord,
  CreditLedgerRecord,
  ProjectRecord,
  ProjectVersionRecord,
  WorkspaceMemberRecord,
  WorkspaceSummary,
} from "@/lib/projects/service";
import { assertWorkspacePermission } from "@/lib/security/rbac";
import { getTemplateById, STARTER_TEMPLATES } from "@/lib/templates/catalog";
import { slugify } from "@/lib/utils";
import type {
  CreateProjectInput,
  ProjectFile,
  WorkspaceRole,
} from "@/lib/validation/project";
import { getPrismaClient } from "./prisma";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function parseFilesJson(raw: unknown): ProjectFile[] {
  if (!Array.isArray(raw)) return [];
  return raw as ProjectFile[];
}

function buildBlankFiles(name: string): ProjectFile[] {
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name}</title>
</head>
<body>
  <main class="container">
    <h1>${name}</h1>
    <p>Generated with Universal App Builder.</p>
  </main>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; background: #09090b; color: #fafafa; padding: 40px 24px; }
.container { max-width: 760px; margin: 0 auto; }
h1 { font-size: 2.25rem; margin-bottom: 12px; }
p { color: #a1a1aa; }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `console.log("App ready:", document.title);`,
    },
  ];
}

function mapProjectRecord(row: {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  description: string | null;
  framework: "nextjs" | "react_vite" | "static_html";
  templateId: string | null;
  visibility: "private" | "unlisted" | "public";
  activeVersionId: string | null;
  createdAt: Date;
  updatedAt: Date;
  versions: Array<{
    id: string;
    versionNumber: number;
    summary: string;
    filesJson: unknown;
    createdAt: Date;
  }>;
}): ProjectRecord {
  const sortedVersions = row.versions
    .slice()
    .sort((a, b) => a.versionNumber - b.versionNumber);

  const activeVersion =
    sortedVersions.find((v) => v.id === row.activeVersionId) ??
    sortedVersions[sortedVersions.length - 1];

  const mappedVersions: ProjectVersionRecord[] = sortedVersions.map((v) => ({
    versionNumber: v.versionNumber,
    summary: v.summary,
    createdAt: v.createdAt.toISOString(),
    files: parseFilesJson(v.filesJson),
  }));

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    slug: row.slug,
    description: row.description ?? "",
    framework: row.framework,
    templateId: row.templateId,
    visibility: row.visibility === "public" ? "public" : "private",
    activeVersionNumber: activeVersion?.versionNumber ?? 1,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    versions: mappedVersions,
  };
}

async function ensureSeededDatabase() {
  const prisma = getPrismaClient();
  const count = await prisma.workspace.count();
  if (count > 0) return;

  const founder = await prisma.user.upsert({
    where: { authProviderId: "user_demo_founder" },
    update: {},
    create: {
      authProviderId: "user_demo_founder",
      email: "founder@universalapp.dev",
      name: "Demo Founder",
    },
  });

  const editor = await prisma.user.upsert({
    where: { authProviderId: "user_demo_editor" },
    update: {},
    create: {
      authProviderId: "user_demo_editor",
      email: "editor@universalapp.dev",
      name: "Team Editor",
    },
  });

  const personal = await prisma.workspace.create({
    data: {
      name: "Personal Studio Workspace",
      slug: "ws_demo",
      ownerId: founder.id,
      planTier: "free",
      members: {
        create: [
          { userId: founder.id, role: "owner" },
          { userId: editor.id, role: "editor" },
        ],
      },
      creditEntries: {
        create: {
          delta: 100,
          reason: "monthly_grant",
          userId: founder.id,
        },
      },
      auditLogs: {
        create: {
          actorId: founder.id,
          action: "workspace.initialized",
          resourceType: "workspace",
          resourceId: "ws_demo",
          summary: "Provisioned Personal Studio Workspace with 100 starter credits",
        },
      },
    },
  });

  const agency = await prisma.workspace.create({
    data: {
      name: "Client Agency Workspace",
      slug: "ws_agency",
      ownerId: founder.id,
      planTier: "pro",
      members: {
        create: [{ userId: founder.id, role: "owner" }],
      },
      creditEntries: {
        create: {
          delta: 500,
          reason: "monthly_grant",
          userId: founder.id,
        },
      },
    },
  });

  const starter = STARTER_TEMPLATES[0];
  const personalProj = await prisma.project.create({
    data: {
      workspaceId: personal.id,
      name: starter.name,
      slug: "saas-launch-landing",
      description: starter.description,
      framework: starter.framework,
      visibility: "private",
    },
  });
  const personalVer = await prisma.projectVersion.create({
    data: {
      projectId: personalProj.id,
      versionNumber: 1,
      summary: `Cloned template: ${starter.name}`,
      snapshotStorageKey: `pg://${personalProj.id}/v1`,
      filesJson: starter.files as unknown as Prisma.InputJsonValue,
      createdById: founder.id,
    },
  });
  await prisma.project.update({
    where: { id: personalProj.id },
    data: { activeVersionId: personalVer.id },
  });

  const ops = STARTER_TEMPLATES[1];
  const agencyProj = await prisma.project.create({
    data: {
      workspaceId: agency.id,
      name: ops.name,
      slug: "revenue-ops-dashboard",
      description: ops.description,
      framework: ops.framework,
      visibility: "private",
    },
  });
  const agencyVer = await prisma.projectVersion.create({
    data: {
      projectId: agencyProj.id,
      versionNumber: 1,
      summary: `Cloned template: ${ops.name}`,
      snapshotStorageKey: `pg://${agencyProj.id}/v1`,
      filesJson: ops.files as unknown as Prisma.InputJsonValue,
      createdById: founder.id,
    },
  });
  await prisma.project.update({
    where: { id: agencyProj.id },
    data: { activeVersionId: agencyVer.id },
  });
}

async function resolveWorkspace(workspaceIdOrSlug: string) {
  await ensureSeededDatabase();
  const prisma = getPrismaClient();

  const found = isUuid(workspaceIdOrSlug)
    ? await prisma.workspace.findUnique({ where: { id: workspaceIdOrSlug } })
    : await prisma.workspace.findUnique({ where: { slug: workspaceIdOrSlug } });

  if (found) return found;
  throw new Error("Workspace not found.");
}

async function resolveActor(actorAuthId: string) {
  const prisma = getPrismaClient();
  const existing = await prisma.user.findUnique({
    where: { authProviderId: actorAuthId },
  });
  if (existing) return existing;

  return prisma.user.create({
    data: {
      authProviderId: actorAuthId,
      email: `${slugify(actorAuthId) || "member"}@universalapp.dev`,
      name: actorAuthId,
    },
  });
}

async function getPgCreditBalance(workspaceUuid: string): Promise<number> {
  const prisma = getPrismaClient();
  const agg = await prisma.creditLedger.aggregate({
    where: { workspaceId: workspaceUuid },
    _sum: { delta: true },
  });
  return agg._sum.delta ?? 0;
}

export async function pgListWorkspaces(actorEmail?: string): Promise<WorkspaceSummary[]> {
  await ensureSeededDatabase();
  const prisma = getPrismaClient();
  const normalized = actorEmail?.trim().toLowerCase();

  const rows = normalized
    ? await prisma.workspace.findMany({
        where: {
          members: {
            some: { user: { email: normalized } },
          },
        },
        orderBy: { createdAt: "asc" },
      })
    : await prisma.workspace.findMany({
        where: { slug: "ws_demo" },
        orderBy: { createdAt: "asc" },
      });

  return rows.map((ws) => ({
    id: ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id,
    name: ws.name,
    planTier: ws.planTier,
  }));
}

export async function pgCreateWorkspace(
  name: string,
  actorId: string,
): Promise<WorkspaceSummary> {
  await ensureSeededDatabase();
  const prisma = getPrismaClient();
  const actor = await resolveActor(actorId);
  const slug = `${slugify(name) || "workspace"}-${crypto.randomUUID().slice(0, 6)}`;

  const ws = await prisma.workspace.create({
    data: {
      name: name.trim(),
      slug,
      ownerId: actor.id,
      planTier: "free",
      members: { create: { userId: actor.id, role: "owner" } },
      creditEntries: {
        create: { delta: 100, reason: "monthly_grant", userId: actor.id },
      },
      auditLogs: {
        create: {
          actorId: actor.id,
          action: "workspace.created",
          resourceType: "workspace",
          resourceId: slug,
          summary: `Created workspace "${name.trim()}" with 100 starter credits`,
        },
      },
    },
  });

  return { id: ws.id, name: ws.name, planTier: ws.planTier };
}

export async function pgGetWorkspaceOverview(
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorEmail?: string,
) {
  assertWorkspacePermission(role, "project:read");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);

  const [workspaces, creditBalance, ledgerRows, auditRows, projectRows] =
    await Promise.all([
      pgListWorkspaces(actorEmail),
      getPgCreditBalance(ws.id),
      prisma.creditLedger.findMany({
        where: { workspaceId: ws.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.auditLog.findMany({
        where: { workspaceId: ws.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.project.findMany({
        where: { workspaceId: ws.id, deletedAt: null },
        include: { versions: true },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

  const creditLedger: CreditLedgerRecord[] = ledgerRows.map((e) => ({
    id: e.id,
    workspaceId: ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id,
    delta: e.delta,
    reason: e.reason,
    referenceId: e.referenceId ?? undefined,
    createdAt: e.createdAt.toISOString(),
  }));

  const auditLogs: AuditLogRecord[] = auditRows.map((a) => ({
    id: a.id,
    workspaceId: ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id,
    actorId: a.actorId ?? "system",
    action: a.action,
    resourceType: a.resourceType,
    resourceId: a.resourceId,
    summary: a.summary ?? a.action,
    createdAt: a.createdAt.toISOString(),
  }));

  return {
    workspace: {
      id: ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id,
      name: ws.name,
      planTier: ws.planTier,
    },
    workspaces,
    creditBalance,
    creditLedger,
    auditLogs,
    projects: projectRows.map(mapProjectRecord),
  };
}

export async function pgCreateProject(
  input: CreateProjectInput,
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  assertWorkspacePermission(role, "project:create");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  const template = input.templateId ? getTemplateById(input.templateId) : undefined;
  const files = template
    ? template.files.map((f) => ({ ...f }))
    : buildBlankFiles(input.name);

  const slug = `${slugify(input.name) || "untitled"}-${crypto.randomUUID().slice(0, 4)}`;

  const created = await prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        workspaceId: ws.id,
        name: input.name,
        slug,
        description: input.description ?? template?.description ?? "Custom web application",
        framework: template?.framework ?? input.framework,
        visibility: "private",
      },
    });

    const version = await tx.projectVersion.create({
      data: {
        projectId: project.id,
        versionNumber: 1,
        summary: template ? `Cloned template: ${template.name}` : "Created blank project",
        snapshotStorageKey: `pg://${project.id}/v1`,
        filesJson: files as unknown as Prisma.InputJsonValue,
        createdById: actor.id,
      },
    });

    const updated = await tx.project.update({
      where: { id: project.id },
      data: { activeVersionId: version.id },
      include: { versions: true },
    });

    await tx.auditLog.create({
      data: {
        workspaceId: ws.id,
        actorId: actor.id,
        action: "project.created",
        resourceType: "project",
        resourceId: project.id,
        summary: `Created project "${project.name}"`,
      },
    });

    return updated;
  });

  return {
    project: mapProjectRecord(created),
    creditBalance: await getPgCreditBalance(ws.id),
  };
}

export async function pgGetProjectById(
  projectId: string,
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  assertWorkspacePermission(role, "project:read");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);

  if (!isUuid(projectId)) {
    throw new Error("Project not found.");
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ws.id, deletedAt: null },
    include: { versions: true },
  });

  if (!project) throw new Error("Project not found.");
  return {
    project: mapProjectRecord(project),
    creditBalance: await getPgCreditBalance(ws.id),
  };
}

export async function pgSaveProjectSnapshot(
  projectId: string,
  summary: string,
  files: ProjectFile[],
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  assertWorkspacePermission(role, "project:edit");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(projectId)) throw new Error("Project not found.");

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.project.findFirst({
      where: { id: projectId, workspaceId: ws.id, deletedAt: null },
      include: { versions: true },
    });
    if (!existing) throw new Error("Project not found.");

    const nextNumber =
      existing.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

    const ver = await tx.projectVersion.create({
      data: {
        projectId: existing.id,
        versionNumber: nextNumber,
        summary,
        snapshotStorageKey: `pg://${existing.id}/v${nextNumber}`,
        filesJson: files as unknown as Prisma.InputJsonValue,
        createdById: actor.id,
      },
    });

    const saved = await tx.project.update({
      where: { id: existing.id },
      data: { activeVersionId: ver.id },
      include: { versions: true },
    });

    await tx.auditLog.create({
      data: {
        workspaceId: ws.id,
        actorId: actor.id,
        action: "project.snapshot_saved",
        resourceType: "project",
        resourceId: existing.id,
        summary: `Saved v${nextNumber} of "${existing.name}"`,
      },
    });

    return saved;
  });

  return {
    project: mapProjectRecord(updated),
    creditBalance: await getPgCreditBalance(ws.id),
  };
}

export async function pgRestoreProjectVersion(
  projectId: string,
  versionNumber: number,
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  assertWorkspacePermission(role, "project:edit");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(projectId)) throw new Error("Project not found.");

  const project = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ws.id, deletedAt: null },
    include: { versions: true },
  });
  if (!project) throw new Error("Project not found.");

  const target = project.versions.find((v) => v.versionNumber === versionNumber);
  if (!target) throw new Error(`Version ${versionNumber} not found.`);

  const updated = await prisma.project.update({
    where: { id: project.id },
    data: { activeVersionId: target.id },
    include: { versions: true },
  });

  await prisma.auditLog.create({
    data: {
      workspaceId: ws.id,
      actorId: actor.id,
      action: "project.version_restored",
      resourceType: "project",
      resourceId: project.id,
      summary: `Restored "${project.name}" to v${versionNumber}`,
    },
  });

  return {
    project: mapProjectRecord(updated),
    creditBalance: await getPgCreditBalance(ws.id),
  };
}

export async function pgRunProjectAiPrompt(
  projectId: string,
  prompt: string,
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
): Promise<{ project: ProjectRecord; creditBalance: number; aiRun: AiRunRecord }> {
  assertWorkspacePermission(role, "project:edit");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(projectId)) throw new Error("Project not found.");

  const existing = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ws.id, deletedAt: null },
    include: { versions: true },
  });
  if (!existing) throw new Error("Project not found.");

  const currentBalance = await getPgCreditBalance(ws.id);
  const minCost = process.env.GEMINI_API_KEY?.trim() ? 10 : 5;
  if (!canSpendCredits(currentBalance, minCost)) {
    throw new Error("Insufficient credits for this AI generation.");
  }

  const activeVer =
    existing.versions.find((v) => v.id === existing.activeVersionId) ??
    existing.versions[existing.versions.length - 1];

  const generation = await generateProjectFiles(
    prompt,
    parseFilesJson(activeVer?.filesJson),
  );
  const charge = buildAiChargeEntry(currentBalance, generation.creditsCharged);

  const txResult = await prisma.$transaction(async (tx) => {
    const nextNumber =
      existing.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

    const ver = await tx.projectVersion.create({
      data: {
        projectId: existing.id,
        versionNumber: nextNumber,
        summary: generation.summary,
        snapshotStorageKey: `pg://${existing.id}/v${nextNumber}`,
        filesJson: generation.files as unknown as Prisma.InputJsonValue,
        createdById: actor.id,
      },
    });

    const updatedProject = await tx.project.update({
      where: { id: existing.id },
      data: { activeVersionId: ver.id },
      include: { versions: true },
    });

    const aiRunRow = await tx.aiRun.create({
      data: {
        projectId: existing.id,
        userId: actor.id,
        prompt,
        modelName: generation.modelName,
        inputTokens: generation.inputTokens,
        outputTokens: generation.outputTokens,
        creditsCharged: generation.creditsCharged,
        status: "succeeded",
        resultingVersionId: ver.id,
      },
    });

    await tx.creditLedger.create({
      data: {
        workspaceId: ws.id,
        userId: actor.id,
        delta: charge.delta,
        reason: charge.reason,
        referenceId: aiRunRow.id,
      },
    });

    await tx.auditLog.create({
      data: {
        workspaceId: ws.id,
        actorId: actor.id,
        action: "project.ai_generated",
        resourceType: "project",
        resourceId: existing.id,
        summary: `AI generated v${nextNumber} (-${generation.creditsCharged} credits)`,
      },
    });

    return { updatedProject, aiRunRow, nextNumber };
  });

  return {
    project: mapProjectRecord(txResult.updatedProject),
    creditBalance: await getPgCreditBalance(ws.id),
    aiRun: {
      id: txResult.aiRunRow.id,
      projectId: existing.id,
      prompt,
      modelName: generation.modelName,
      mode: generation.mode,
      creditsCharged: generation.creditsCharged,
      resultingVersion: txResult.nextNumber,
      createdAt: txResult.aiRunRow.createdAt.toISOString(),
    },
  };
}

export async function pgApplyBillingAction(
  action:
    | "topup_100"
    | "upgrade_pro"
    | "upgrade_pro_monthly"
    | "upgrade_pro_semiannual",
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
  payment?: PaymentReceiptInput,
): Promise<{ workspace: WorkspaceSummary; creditBalance: number }> {
  assertWorkspacePermission(role, "workspace:manage_billing");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);
  const paymentNote = payment ? ` via ${formatPaymentSummary(payment)}` : "";

  const updatedWs = await prisma.$transaction(async (tx) => {
    if (action === "upgrade_pro" || action === "upgrade_pro_monthly") {
      const nextWs = await tx.workspace.update({
        where: { id: ws.id },
        data: { planTier: "pro" },
      });
      await tx.creditLedger.create({
        data: {
          workspaceId: ws.id,
          userId: actor.id,
          delta: 500,
          reason: "monthly_grant",
        },
      });
      await tx.auditLog.create({
        data: {
          workspaceId: ws.id,
          actorId: actor.id,
          action: "billing.plan_upgraded",
          resourceType: "workspace",
          resourceId: ws.id,
          summary: `Paid $10.00${paymentNote} — Activated Pro Monthly ($10/mo) and granted 500 credits`,
        },
      });
      return nextWs;
    }

    if (action === "upgrade_pro_semiannual") {
      const nextWs = await tx.workspace.update({
        where: { id: ws.id },
        data: { planTier: "pro_6m" },
      });
      await tx.creditLedger.create({
        data: {
          workspaceId: ws.id,
          userId: actor.id,
          delta: 3000,
          reason: "monthly_grant",
        },
      });
      await tx.auditLog.create({
        data: {
          workspaceId: ws.id,
          actorId: actor.id,
          action: "billing.plan_upgraded",
          resourceType: "workspace",
          resourceId: ws.id,
          summary: `Paid $50.00${paymentNote} — Activated Pro 6-Month Pass ($50 / 6 mo) and granted 3,000 credits`,
        },
      });
      return nextWs;
    }

    await tx.creditLedger.create({
      data: {
        workspaceId: ws.id,
        userId: actor.id,
        delta: 100,
        reason: "top_up",
      },
    });
    await tx.auditLog.create({
      data: {
        workspaceId: ws.id,
        actorId: actor.id,
        action: "billing.credits_topped_up",
        resourceType: "workspace",
        resourceId: ws.id,
        summary: `Paid $5.00${paymentNote} — Purchased +100 AI credit top-up pack`,
      },
    });
    return ws;
  });

  return {
    workspace: {
      id: updatedWs.slug === "ws_demo" || updatedWs.slug === "ws_agency" ? updatedWs.slug : updatedWs.id,
      name: updatedWs.name,
      planTier: updatedWs.planTier,
    },
    creditBalance: await getPgCreditBalance(ws.id),
  };
}

export async function pgSetProjectVisibility(
  projectId: string,
  visibility: "private" | "public",
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
): Promise<{ project: ProjectRecord }> {
  assertWorkspacePermission(role, "project:deploy");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(projectId)) throw new Error("Project not found.");

  const existing = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ws.id, deletedAt: null },
  });
  if (!existing) throw new Error("Project not found.");

  const updated = await prisma.project.update({
    where: { id: existing.id },
    data: { visibility },
    include: { versions: true },
  });

  await prisma.auditLog.create({
    data: {
      workspaceId: ws.id,
      actorId: actor.id,
      action: "project.visibility_changed",
      resourceType: "project",
      resourceId: existing.id,
      summary: `Set "${existing.name}" visibility to ${visibility}`,
    },
  });

  return { project: mapProjectRecord(updated) };
}

export async function pgDeleteProject(
  projectId: string,
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
): Promise<{ deletedId: string }> {
  assertWorkspacePermission(role, "project:delete");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(projectId)) throw new Error("Project not found.");

  const existing = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ws.id, deletedAt: null },
  });
  if (!existing) throw new Error("Project not found.");

  await prisma.project.update({
    where: { id: existing.id },
    data: { deletedAt: new Date() },
  });

  await prisma.auditLog.create({
    data: {
      workspaceId: ws.id,
      actorId: actor.id,
      action: "project.deleted",
      resourceType: "project",
      resourceId: existing.id,
      summary: `Deleted project "${existing.name}"`,
    },
  });

  return { deletedId: existing.id };
}

export async function pgGetPublicProjectPreview(projectId: string) {
  if (!isUuid(projectId)) return null;
  const prisma = getPrismaClient();
  const project = await prisma.project.findFirst({
    where: { id: projectId, visibility: "public", deletedAt: null },
    include: { versions: true },
  });
  if (!project) return null;

  const active =
    project.versions.find((v) => v.id === project.activeVersionId) ??
    project.versions[project.versions.length - 1];
  if (!active) return null;

  return {
    id: project.id,
    name: project.name,
    versionNumber: active.versionNumber,
    files: parseFilesJson(active.filesJson),
  };
}

export async function pgCloneUrlIntoProject(
  projectId: string,
  rawUrl: string,
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
  options?: WebsiteCloneOptions,
): Promise<{ project: ProjectRecord; sourceTitle: string; mode: "gemini" | "local_engine" }> {
  assertWorkspacePermission(role, "project:edit");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(projectId)) throw new Error("Project not found.");

  const existing = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ws.id, deletedAt: null },
    include: { versions: true },
  });
  if (!existing) throw new Error("Project not found.");

  const cloned = await executeWebsiteClone(rawUrl, options);
  const nextNumber =
    existing.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

  const updated = await prisma.$transaction(async (tx) => {
    const ver = await tx.projectVersion.create({
      data: {
        projectId: existing.id,
        versionNumber: nextNumber,
        summary: cloned.summary,
        snapshotStorageKey: `pg://${existing.id}/v${nextNumber}`,
        filesJson: cloned.files as unknown as Prisma.InputJsonValue,
        createdById: actor.id,
      },
    });

    const saved = await tx.project.update({
      where: { id: existing.id },
      data: { activeVersionId: ver.id },
      include: { versions: true },
    });

    await tx.auditLog.create({
      data: {
        workspaceId: ws.id,
        actorId: actor.id,
        action: "project.url_cloned",
        resourceType: "project",
        resourceId: existing.id,
        summary: `Cloned layout from ${cloned.sourceUrl ?? rawUrl} into v${nextNumber}`,
      },
    });

    return saved;
  });

  return {
    project: mapProjectRecord(updated),
    sourceTitle: cloned.sourceTitle,
    mode: cloned.mode,
  };
}

export async function pgCloneAppIntoProject(
  projectId: string,
  appTarget: string,
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
  options?: AppCloneOptions,
): Promise<{ project: ProjectRecord; sourceTitle: string; mode: "gemini" | "local_engine" }> {
  assertWorkspacePermission(role, "project:edit");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(projectId)) throw new Error("Project not found.");

  const existing = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ws.id, deletedAt: null },
    include: { versions: true },
  });
  if (!existing) throw new Error("Project not found.");

  const cloned = await executeAppClone(appTarget, options);
  const nextNumber =
    existing.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

  const updated = await prisma.$transaction(async (tx) => {
    const ver = await tx.projectVersion.create({
      data: {
        projectId: existing.id,
        versionNumber: nextNumber,
        summary: cloned.summary,
        snapshotStorageKey: `pg://${existing.id}/v${nextNumber}`,
        filesJson: cloned.files as unknown as Prisma.InputJsonValue,
        createdById: actor.id,
      },
    });

    const saved = await tx.project.update({
      where: { id: existing.id },
      data: { activeVersionId: ver.id },
      include: { versions: true },
    });

    await tx.auditLog.create({
      data: {
        workspaceId: ws.id,
        actorId: actor.id,
        action: "project.app_cloned",
        resourceType: "project",
        resourceId: existing.id,
        summary: `Cloned app "${cloned.sourceTitle}" into v${nextNumber}`,
      },
    });

    return saved;
  });

  return {
    project: mapProjectRecord(updated),
    sourceTitle: cloned.sourceTitle,
    mode: cloned.mode,
  };
}

export async function pgRemixPublicProject(
  sourceProjectId: string,
  targetWorkspaceIdOrSlug: string,
  role: WorkspaceRole,
  actorId: string,
): Promise<{ project: ProjectRecord }> {
  assertWorkspacePermission(role, "project:create");
  if (!isUuid(sourceProjectId)) throw new Error("Public project not found.");

  const prisma = getPrismaClient();
  const source = await prisma.project.findFirst({
    where: { id: sourceProjectId, visibility: "public", deletedAt: null },
    include: { versions: true },
  });
  if (!source) throw new Error("Public project not found.");

  const active =
    source.versions.find((v) => v.id === source.activeVersionId) ??
    source.versions[source.versions.length - 1];

  const targetWs = await resolveWorkspace(targetWorkspaceIdOrSlug);
  const actor = await resolveActor(actorId);
  const slug = `${slugify(`${source.name} remix`) || "remixed"}-${crypto.randomUUID().slice(0, 4)}`;

  const created = await prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        workspaceId: targetWs.id,
        name: `${source.name} Remix`,
        slug,
        description: `Remixed from public app "${source.name}"`,
        framework: source.framework,
        visibility: "private",
      },
    });

    const ver = await tx.projectVersion.create({
      data: {
        projectId: project.id,
        versionNumber: 1,
        summary: `Remixed from ${source.name} (v${active?.versionNumber ?? 1})`,
        snapshotStorageKey: `pg://${project.id}/v1`,
        filesJson: parseFilesJson(active?.filesJson) as unknown as Prisma.InputJsonValue,
        createdById: actor.id,
      },
    });

    const updated = await tx.project.update({
      where: { id: project.id },
      data: { activeVersionId: ver.id },
      include: { versions: true },
    });

    await tx.auditLog.create({
      data: {
        workspaceId: targetWs.id,
        actorId: actor.id,
        action: "project.remixed",
        resourceType: "project",
        resourceId: project.id,
        summary: `Remixed public project "${source.name}"`,
      },
    });

    return updated;
  });

  return { project: mapProjectRecord(created) };
}

export async function pgListWorkspaceMembers(
  workspaceIdOrSlug: string,
  role: WorkspaceRole,
): Promise<WorkspaceMemberRecord[]> {
  assertWorkspacePermission(role, "project:read");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const rows = await prisma.workspaceMember.findMany({
    where: { workspaceId: ws.id },
    include: { user: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((m) => ({
    id: m.id,
    workspaceId: ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id,
    email: m.user.email,
    name: m.user.name ?? m.user.email,
    role: m.role,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function pgInviteWorkspaceMember(
  input: { email: string; name: string; role: WorkspaceRole },
  workspaceIdOrSlug: string,
  actorRole: WorkspaceRole,
  actorId: string,
): Promise<WorkspaceMemberRecord> {
  assertWorkspacePermission(actorRole, "workspace:manage_members");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);
  const email = input.email.trim().toLowerCase();

  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        authProviderId: `invited_${crypto.randomUUID().slice(0, 8)}`,
        email,
        name: input.name.trim(),
      },
    });
  }

  const existing = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: ws.id, userId: user.id } },
  });
  if (existing) {
    throw new Error("A member with this email already exists in this workspace.");
  }

  const member = await prisma.workspaceMember.create({
    data: {
      workspaceId: ws.id,
      userId: user.id,
      role: input.role,
    },
    include: { user: true },
  });

  await prisma.auditLog.create({
    data: {
      workspaceId: ws.id,
      actorId: actor.id,
      action: "member.invited",
      resourceType: "workspace_member",
      resourceId: member.id,
      summary: `Invited ${email} as ${input.role}`,
    },
  });

  return {
    id: member.id,
    workspaceId: ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id,
    email: member.user.email,
    name: member.user.name ?? email,
    role: member.role,
    createdAt: member.createdAt.toISOString(),
  };
}

export async function pgUpdateWorkspaceMemberRole(
  memberId: string,
  nextRole: WorkspaceRole,
  workspaceIdOrSlug: string,
  actorRole: WorkspaceRole,
  actorId: string,
): Promise<WorkspaceMemberRecord> {
  assertWorkspacePermission(actorRole, "workspace:manage_members");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(memberId)) throw new Error("Member not found.");

  const member = await prisma.workspaceMember.findFirst({
    where: { id: memberId, workspaceId: ws.id },
    include: { user: true },
  });
  if (!member) throw new Error("Member not found.");

  if (member.role === "owner" && nextRole !== "owner") {
    const ownerCount = await prisma.workspaceMember.count({
      where: { workspaceId: ws.id, role: "owner" },
    });
    if (ownerCount <= 1) throw new Error("Cannot demote the last workspace owner.");
  }

  const updated = await prisma.workspaceMember.update({
    where: { id: member.id },
    data: { role: nextRole },
    include: { user: true },
  });

  await prisma.auditLog.create({
    data: {
      workspaceId: ws.id,
      actorId: actor.id,
      action: "member.role_updated",
      resourceType: "workspace_member",
      resourceId: member.id,
      summary: `Changed ${member.user.email} role to ${nextRole}`,
    },
  });

  return {
    id: updated.id,
    workspaceId: ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id,
    email: updated.user.email,
    name: updated.user.name ?? updated.user.email,
    role: updated.role,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function pgRemoveWorkspaceMember(
  memberId: string,
  workspaceIdOrSlug: string,
  actorRole: WorkspaceRole,
  actorId: string,
): Promise<{ removedId: string }> {
  assertWorkspacePermission(actorRole, "workspace:manage_members");
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(workspaceIdOrSlug);
  const actor = await resolveActor(actorId);

  if (!isUuid(memberId)) throw new Error("Member not found.");

  const member = await prisma.workspaceMember.findFirst({
    where: { id: memberId, workspaceId: ws.id },
    include: { user: true },
  });
  if (!member) throw new Error("Member not found.");

  if (member.role === "owner") {
    const ownerCount = await prisma.workspaceMember.count({
      where: { workspaceId: ws.id, role: "owner" },
    });
    if (ownerCount <= 1) throw new Error("Cannot remove the last workspace owner.");
  }

  await prisma.workspaceMember.delete({ where: { id: member.id } });
  await prisma.auditLog.create({
    data: {
      workspaceId: ws.id,
      actorId: actor.id,
      action: "member.removed",
      resourceType: "workspace_member",
      resourceId: memberId,
      summary: `Removed ${member.user.email} from workspace`,
    },
  });

  return { removedId: memberId };
}

export interface AuthenticatedAccountResult {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  role: WorkspaceRole;
}

export async function pgRegisterUserAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthenticatedAccountResult> {
  await ensureSeededDatabase();
  const prisma = getPrismaClient();
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new Error("An account with this email already exists.");
  }

  const passwordHash = hashPassword(input.password);
  const slug = `${slugify(name) || "workspace"}-${crypto.randomUUID().slice(0, 6)}`;

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        authProviderId: `local_${crypto.randomUUID().slice(0, 12)}`,
        email,
        name,
        passwordHash,
      },
    });

    const ws = await tx.workspace.create({
      data: {
        name: `${name}'s Workspace`,
        slug,
        ownerId: user.id,
        planTier: "free",
        members: { create: { userId: user.id, role: "owner" } },
        creditEntries: {
          create: { delta: 100, reason: "monthly_grant", userId: user.id },
        },
        auditLogs: {
          create: {
            actorId: user.id,
            action: "user.registered",
            resourceType: "user",
            resourceId: user.id,
            summary: `Registered account ${email} and provisioned workspace`,
          },
        },
      },
    });

    return { user, ws };
  });

  return {
    userId: result.user.authProviderId,
    email: result.user.email,
    name: result.user.name ?? name,
    workspaceId: result.ws.id,
    role: "owner",
  };
}

export async function pgAuthenticateUserAccount(input: {
  email: string;
  password: string;
}): Promise<AuthenticatedAccountResult> {
  await ensureSeededDatabase();
  const prisma = getPrismaClient();
  const email = input.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      memberships: {
        include: { workspace: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!user || !user.passwordHash) {
    dummyVerifyPassword(input.password);
    throw new Error("Invalid email or password.");
  }
  if (!verifyPassword(input.password, user.passwordHash)) {
    throw new Error("Invalid email or password.");
  }

  const primaryMembership = user.memberships[0];
  if (!primaryMembership) {
    throw new Error("No workspace membership found for this account.");
  }

  const wsId =
    primaryMembership.workspace.slug === "ws_demo" ||
    primaryMembership.workspace.slug === "ws_agency"
      ? primaryMembership.workspace.slug
      : primaryMembership.workspace.id;

  return {
    userId: user.authProviderId,
    email: user.email,
    name: user.name ?? user.email,
    workspaceId: wsId,
    role: primaryMembership.role,
  };
}

export async function pgResolveUserWorkspaceSwitch(
  email: string,
  targetWorkspaceIdOrSlug: string,
): Promise<{ workspaceId: string; role: WorkspaceRole }> {
  await ensureSeededDatabase();
  const prisma = getPrismaClient();
  const ws = await resolveWorkspace(targetWorkspaceIdOrSlug);
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    throw new Error("Account not found.");
  }

  const membership = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: ws.id, userId: user.id } },
  });
  if (!membership) {
    throw new Error("Forbidden: you are not a member of this workspace.");
  }

  const wsId = ws.slug === "ws_demo" || ws.slug === "ws_agency" ? ws.slug : ws.id;
  return { workspaceId: wsId, role: membership.role };
}
