import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { generateProjectFiles } from "@/lib/ai/generator";
import { dummyVerifyPassword, hashPassword, verifyPassword } from "@/lib/auth/password";
import { formatPaymentSummary, type PaymentReceiptInput } from "@/lib/billing/payment";
import {
  executeAppClone,
  executeWebsiteClone,
  type AppCloneOptions,
  type WebsiteCloneOptions,
} from "@/lib/cloner/clone-runner";
import { isPostgresConfigured } from "@/lib/db/config";
import {
  pgApplyBillingAction,
  pgAuthenticateUserAccount,
  pgCloneAppIntoProject,
  pgCloneUrlIntoProject,
  pgCreateProject,
  pgCreateWorkspace,
  pgDeleteProject,
  pgGetProjectById,
  pgGetPublicProjectPreview,
  pgGetWorkspaceOverview,
  pgInviteWorkspaceMember,
  pgListWorkspaceMembers,
  pgListWorkspaces,
  pgRegisterUserAccount,
  pgRemixPublicProject,
  pgRemoveWorkspaceMember,
  pgResolveUserWorkspaceSwitch,
  pgRestoreProjectVersion,
  pgRunProjectAiPrompt,
  pgSaveProjectSnapshot,
  pgSetProjectVisibility,
  pgUpdateWorkspaceMemberRole,
} from "@/lib/db/postgres-repository";
import {
  buildAiChargeEntry,
  calculateCreditBalance,
  canSpendCredits,
  type CreditEntry,
} from "@/lib/credits/ledger";
import { assertWorkspacePermission } from "@/lib/security/rbac";
import { getTemplateById, STARTER_TEMPLATES } from "@/lib/templates/catalog";
import { slugify } from "@/lib/utils";
import type {
  CreateProjectInput,
  ProjectFile,
  ProjectFramework,
  WorkspaceRole,
} from "@/lib/validation/project";

export interface ProjectVersionRecord {
  versionNumber: number;
  summary: string;
  createdAt: string;
  files: ProjectFile[];
}

export interface AiRunRecord {
  id: string;
  projectId: string;
  prompt: string;
  modelName: string;
  mode: "gemini" | "local_engine";
  creditsCharged: number;
  resultingVersion: number;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  description: string;
  framework: ProjectFramework;
  templateId: string | null;
  visibility: "private" | "public";
  activeVersionNumber: number;
  createdAt: string;
  updatedAt: string;
  versions: ProjectVersionRecord[];
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  planTier: string;
}

export interface CreditLedgerRecord extends CreditEntry {
  id: string;
  workspaceId: string;
  createdAt: string;
  referenceId?: string;
}

export interface AuditLogRecord {
  id: string;
  workspaceId: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  createdAt: string;
}

export interface WorkspaceMemberRecord {
  id: string;
  workspaceId: string;
  email: string;
  name: string;
  role: WorkspaceRole;
  createdAt: string;
}

export interface AuthAccountRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
}

export interface LocalDatabaseState {
  workspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  accounts: AuthAccountRecord[];
  members: WorkspaceMemberRecord[];
  creditLedger: CreditLedgerRecord[];
  projects: ProjectRecord[];
  aiRuns: AiRunRecord[];
  auditLogs: AuditLogRecord[];
}

export const DEFAULT_WORKSPACE_ID = "ws_demo";
export const AGENCY_WORKSPACE_ID = "ws_agency";
const DEFAULT_DB_PATH = path.join(process.cwd(), ".data", "local-db.json");

function shouldUsePostgres(dbPath: string): boolean {
  return dbPath === DEFAULT_DB_PATH && isPostgresConfigured();
}

function createInitialState(): LocalDatabaseState {
  const starter = STARTER_TEMPLATES[0];
  const opsTemplate = STARTER_TEMPLATES[1];
  const now = new Date().toISOString();

  const personalWs: WorkspaceSummary = {
    id: DEFAULT_WORKSPACE_ID,
    name: "Personal Studio Workspace",
    planTier: "free",
  };
  const agencyWs: WorkspaceSummary = {
    id: AGENCY_WORKSPACE_ID,
    name: "Client Agency Workspace",
    planTier: "pro",
  };

  return {
    workspace: personalWs,
    workspaces: [personalWs, agencyWs],
    accounts: [],
    members: [
      {
        id: "mem_demo_owner",
        workspaceId: DEFAULT_WORKSPACE_ID,
        email: "founder@universalapp.dev",
        name: "Demo Founder",
        role: "owner",
        createdAt: now,
      },
      {
        id: "mem_demo_editor",
        workspaceId: DEFAULT_WORKSPACE_ID,
        email: "editor@universalapp.dev",
        name: "Team Editor",
        role: "editor",
        createdAt: now,
      },
      {
        id: "mem_agency_owner",
        workspaceId: AGENCY_WORKSPACE_ID,
        email: "founder@universalapp.dev",
        name: "Demo Founder",
        role: "owner",
        createdAt: now,
      },
    ],
    creditLedger: [
      {
        id: crypto.randomUUID(),
        workspaceId: DEFAULT_WORKSPACE_ID,
        delta: 100,
        reason: "monthly_grant",
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        workspaceId: AGENCY_WORKSPACE_ID,
        delta: 500,
        reason: "monthly_grant",
        createdAt: now,
      },
    ],
    projects: [
      {
        id: "proj_demo_launchpad",
        workspaceId: DEFAULT_WORKSPACE_ID,
        name: starter.name,
        slug: "saas-launch-landing",
        description: starter.description,
        framework: starter.framework,
        templateId: starter.id,
        visibility: "private",
        activeVersionNumber: 1,
        createdAt: now,
        updatedAt: now,
        versions: [
          {
            versionNumber: 1,
            summary: `Cloned template: ${starter.name}`,
            createdAt: now,
            files: starter.files.map((file) => ({ ...file })),
          },
        ],
      },
      {
        id: "proj_agency_ops",
        workspaceId: AGENCY_WORKSPACE_ID,
        name: opsTemplate.name,
        slug: "revenue-ops-dashboard",
        description: opsTemplate.description,
        framework: opsTemplate.framework,
        templateId: opsTemplate.id,
        visibility: "private",
        activeVersionNumber: 1,
        createdAt: now,
        updatedAt: now,
        versions: [
          {
            versionNumber: 1,
            summary: `Cloned template: ${opsTemplate.name}`,
            createdAt: now,
            files: opsTemplate.files.map((file) => ({ ...file })),
          },
        ],
      },
    ],
    aiRuns: [],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        workspaceId: DEFAULT_WORKSPACE_ID,
        actorId: "system",
        action: "workspace.initialized",
        resourceType: "workspace",
        resourceId: DEFAULT_WORKSPACE_ID,
        summary: "Provisioned Personal Studio Workspace with 100 starter credits",
        createdAt: now,
      },
    ],
  };
}

function normalizeState(raw: Partial<LocalDatabaseState>): LocalDatabaseState {
  const fallback = createInitialState();
  const workspaces =
    raw.workspaces && raw.workspaces.length > 0
      ? raw.workspaces
      : [raw.workspace ?? fallback.workspace, fallback.workspaces[1]!];

  const creditLedger = (raw.creditLedger ?? fallback.creditLedger).map((entry) => ({
    ...entry,
    workspaceId: entry.workspaceId || DEFAULT_WORKSPACE_ID,
  }));

  if (!creditLedger.some((entry) => entry.workspaceId === AGENCY_WORKSPACE_ID)) {
    creditLedger.push({
      id: crypto.randomUUID(),
      workspaceId: AGENCY_WORKSPACE_ID,
      delta: 500,
      reason: "monthly_grant",
      createdAt: new Date().toISOString(),
    });
  }

  const projects = (raw.projects ?? fallback.projects).map((p) => ({
    ...p,
    visibility: p.visibility ?? "private",
  }));

  return {
    workspace: raw.workspace ?? fallback.workspace,
    workspaces,
    accounts: raw.accounts ?? [],
    members: raw.members && raw.members.length > 0 ? raw.members : fallback.members,
    creditLedger,
    projects,
    aiRuns: raw.aiRuns ?? [],
    auditLogs: raw.auditLogs ?? fallback.auditLogs,
  };
}

async function readState(dbPath = DEFAULT_DB_PATH): Promise<LocalDatabaseState> {
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ dbPath, "utf8");
    return normalizeState(JSON.parse(raw) as Partial<LocalDatabaseState>);
  } catch {
    const initial = createInitialState();
    await writeState(initial, dbPath);
    return initial;
  }
}

async function writeState(state: LocalDatabaseState, dbPath = DEFAULT_DB_PATH): Promise<void> {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(dbPath), { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ dbPath, JSON.stringify(state, null, 2), "utf8");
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
    <p>Generated with Universal App Builder. Use the AI prompt box to customize this app.</p>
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

function getWorkspaceCreditBalance(state: LocalDatabaseState, workspaceId: string): number {
  return calculateCreditBalance(
    state.creditLedger.filter((entry) => entry.workspaceId === workspaceId),
  );
}

function appendAuditLog(
  state: LocalDatabaseState,
  params: Omit<AuditLogRecord, "id" | "createdAt">,
): void {
  state.auditLogs.unshift({
    ...params,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  if (state.auditLogs.length > 200) {
    state.auditLogs.length = 200;
  }
}

export async function listWorkspaces(
  dbPath = DEFAULT_DB_PATH,
  actorEmail?: string,
): Promise<WorkspaceSummary[]> {
  if (shouldUsePostgres(dbPath)) return pgListWorkspaces(actorEmail);
  const state = await readState(dbPath);
  const normalized = actorEmail?.trim().toLowerCase();
  if (!normalized) {
    return state.workspaces.filter((ws) => ws.id === DEFAULT_WORKSPACE_ID);
  }
  const memberWsIds = new Set(
    state.members
      .filter((m) => m.email.toLowerCase() === normalized)
      .map((m) => m.workspaceId),
  );
  return state.workspaces.filter((ws) => memberWsIds.has(ws.id));
}

export async function createWorkspace(
  name: string,
  actorId = "user_demo",
  dbPath = DEFAULT_DB_PATH,
): Promise<WorkspaceSummary> {
  if (shouldUsePostgres(dbPath)) return pgCreateWorkspace(name, actorId);
  const state = await readState(dbPath);
  const now = new Date().toISOString();
  const ws: WorkspaceSummary = {
    id: `ws_${crypto.randomUUID().slice(0, 8)}`,
    name: name.trim(),
    planTier: "free",
  };
  state.workspaces.push(ws);
  state.creditLedger.push({
    id: crypto.randomUUID(),
    workspaceId: ws.id,
    delta: 100,
    reason: "monthly_grant",
    createdAt: now,
  });
  appendAuditLog(state, {
    workspaceId: ws.id,
    actorId,
    action: "workspace.created",
    resourceType: "workspace",
    resourceId: ws.id,
    summary: `Created workspace "${ws.name}" with 100 starter credits`,
  });
  await writeState(state, dbPath);
  return ws;
}

export async function getWorkspaceOverview(
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorEmail?: string,
) {
  if (shouldUsePostgres(dbPath)) return pgGetWorkspaceOverview(workspaceId, role, actorEmail);
  assertWorkspacePermission(role, "project:read");
  const state = await readState(dbPath);
  const workspace = state.workspaces.find((ws) => ws.id === workspaceId);
  if (!workspace) {
    throw new Error("Workspace not found.");
  }

  const normalized = actorEmail?.trim().toLowerCase();
  const allowedWorkspaces = normalized
    ? state.workspaces.filter((ws) =>
        state.members.some(
          (m) => m.workspaceId === ws.id && m.email.toLowerCase() === normalized,
        ),
      )
    : [workspace];

  const creditLedger = state.creditLedger
    .filter((entry) => entry.workspaceId === workspace.id)
    .slice()
    .reverse();

  const creditBalance = getWorkspaceCreditBalance(state, workspace.id);
  const projects = state.projects
    .filter((p) => p.workspaceId === workspace.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const auditLogs = state.auditLogs
    .filter((log) => log.workspaceId === workspace.id)
    .slice(0, 30);

  return {
    workspace,
    workspaces: allowedWorkspaces,
    creditBalance,
    creditLedger,
    auditLogs,
    projects,
  };
}

export async function createProject(
  input: CreateProjectInput,
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  if (shouldUsePostgres(dbPath)) {
    return pgCreateProject(input, workspaceId, role, actorId);
  }
  assertWorkspacePermission(role, "project:create");
  const state = await readState(dbPath);
  const now = new Date().toISOString();
  const template = input.templateId ? getTemplateById(input.templateId) : undefined;
  const files = template
    ? template.files.map((f) => ({ ...f }))
    : buildBlankFiles(input.name);

  const project: ProjectRecord = {
    id: `proj_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId,
    name: input.name,
    slug: slugify(input.name) || "untitled-app",
    description: input.description ?? template?.description ?? "Custom web application",
    framework: template?.framework ?? input.framework,
    templateId: template?.id ?? null,
    visibility: "private",
    activeVersionNumber: 1,
    createdAt: now,
    updatedAt: now,
    versions: [
      {
        versionNumber: 1,
        summary: template ? `Cloned template: ${template.name}` : "Created blank project",
        createdAt: now,
        files,
      },
    ],
  };

  state.projects.push(project);
  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.created",
    resourceType: "project",
    resourceId: project.id,
    summary: `Created project "${project.name}"`,
  });
  await writeState(state, dbPath);

  return {
    project,
    creditBalance: getWorkspaceCreditBalance(state, workspaceId),
  };
}

export async function getProjectById(
  projectId: string,
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  if (shouldUsePostgres(dbPath)) return pgGetProjectById(projectId, workspaceId, role);
  assertWorkspacePermission(role, "project:read");
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (!project) {
    throw new Error("Project not found.");
  }
  return {
    project,
    creditBalance: getWorkspaceCreditBalance(state, workspaceId),
  };
}

export async function saveProjectSnapshot(
  projectId: string,
  summary: string,
  files: ProjectFile[],
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  if (shouldUsePostgres(dbPath)) {
    return pgSaveProjectSnapshot(projectId, summary, files, workspaceId, role, actorId);
  }
  assertWorkspacePermission(role, "project:edit");
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (!project) {
    throw new Error("Project not found.");
  }

  const nextVersion =
    project.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
  const now = new Date().toISOString();

  project.versions.push({
    versionNumber: nextVersion,
    summary,
    createdAt: now,
    files: files.map((f) => ({ ...f })),
  });
  project.activeVersionNumber = nextVersion;
  project.updatedAt = now;

  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.snapshot_saved",
    resourceType: "project",
    resourceId: project.id,
    summary: `Saved v${nextVersion} of "${project.name}"`,
  });

  await writeState(state, dbPath);
  return {
    project,
    creditBalance: getWorkspaceCreditBalance(state, workspaceId),
  };
}

export async function restoreProjectVersion(
  projectId: string,
  versionNumber: number,
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
): Promise<{ project: ProjectRecord; creditBalance: number }> {
  if (shouldUsePostgres(dbPath)) {
    return pgRestoreProjectVersion(projectId, versionNumber, workspaceId, role, actorId);
  }
  assertWorkspacePermission(role, "project:edit");
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (!project) {
    throw new Error("Project not found.");
  }

  const target = project.versions.find((v) => v.versionNumber === versionNumber);
  if (!target) {
    throw new Error(`Version ${versionNumber} not found.`);
  }

  project.activeVersionNumber = target.versionNumber;
  project.updatedAt = new Date().toISOString();

  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.version_restored",
    resourceType: "project",
    resourceId: project.id,
    summary: `Restored "${project.name}" to v${versionNumber}`,
  });

  await writeState(state, dbPath);

  return {
    project,
    creditBalance: getWorkspaceCreditBalance(state, workspaceId),
  };
}

export async function runProjectAiPrompt(
  projectId: string,
  prompt: string,
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
): Promise<{
  project: ProjectRecord;
  creditBalance: number;
  aiRun: AiRunRecord;
}> {
  if (shouldUsePostgres(dbPath)) {
    return pgRunProjectAiPrompt(projectId, prompt, workspaceId, role, actorId);
  }
  assertWorkspacePermission(role, "project:edit");
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (!project) {
    throw new Error("Project not found.");
  }

  const currentBalance = getWorkspaceCreditBalance(state, workspaceId);
  const estimatedMinCost = process.env.GEMINI_API_KEY?.trim() ? 10 : 5;
  if (!canSpendCredits(currentBalance, estimatedMinCost)) {
    throw new Error("Insufficient credits for this AI generation.");
  }

  const activeVersion =
    project.versions.find((v) => v.versionNumber === project.activeVersionNumber) ??
    project.versions[project.versions.length - 1];

  const generation = await generateProjectFiles(prompt, activeVersion?.files ?? []);
  const charge = buildAiChargeEntry(currentBalance, generation.creditsCharged);

  const now = new Date().toISOString();
  const nextVersion =
    project.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

  project.versions.push({
    versionNumber: nextVersion,
    summary: generation.summary,
    createdAt: now,
    files: generation.files,
  });
  project.activeVersionNumber = nextVersion;
  project.updatedAt = now;

  const aiRun: AiRunRecord = {
    id: `run_${crypto.randomUUID().slice(0, 8)}`,
    projectId: project.id,
    prompt,
    modelName: generation.modelName,
    mode: generation.mode,
    creditsCharged: generation.creditsCharged,
    resultingVersion: nextVersion,
    createdAt: now,
  };

  state.creditLedger.push({
    ...charge,
    id: crypto.randomUUID(),
    workspaceId,
    referenceId: aiRun.id,
    createdAt: now,
  });
  state.aiRuns.push(aiRun);

  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.ai_generated",
    resourceType: "project",
    resourceId: project.id,
    summary: `AI generated v${nextVersion} (-${generation.creditsCharged} credits)`,
  });

  await writeState(state, dbPath);

  return {
    project,
    creditBalance: getWorkspaceCreditBalance(state, workspaceId),
    aiRun,
  };
}

export async function applyBillingAction(
  action:
    | "topup_100"
    | "upgrade_pro"
    | "upgrade_pro_monthly"
    | "upgrade_pro_semiannual",
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  actorId = "user_demo",
  dbPath = DEFAULT_DB_PATH,
  payment?: PaymentReceiptInput,
): Promise<{
  workspace: WorkspaceSummary;
  creditBalance: number;
}> {
  if (shouldUsePostgres(dbPath)) {
    return pgApplyBillingAction(action, workspaceId, role, actorId, payment);
  }
  assertWorkspacePermission(role, "workspace:manage_billing");
  const state = await readState(dbPath);
  const workspace = state.workspaces.find((ws) => ws.id === workspaceId);
  if (!workspace) {
    throw new Error("Workspace not found.");
  }

  const now = new Date().toISOString();
  const paymentNote = payment ? ` via ${formatPaymentSummary(payment)}` : "";
  if (action === "upgrade_pro" || action === "upgrade_pro_monthly") {
    workspace.planTier = "pro";
    state.creditLedger.push({
      id: crypto.randomUUID(),
      workspaceId,
      delta: 500,
      reason: "monthly_grant",
      referenceId: `local_sub_${crypto.randomUUID().slice(0, 6)}`,
      createdAt: now,
    });
    appendAuditLog(state, {
      workspaceId,
      actorId,
      action: "billing.plan_upgraded",
      resourceType: "workspace",
      resourceId: workspaceId,
      summary: `Paid $10.00${paymentNote} — Activated Pro Monthly ($10/mo) and granted 500 credits`,
    });
  } else if (action === "upgrade_pro_semiannual") {
    workspace.planTier = "pro_6m";
    state.creditLedger.push({
      id: crypto.randomUUID(),
      workspaceId,
      delta: 3000,
      reason: "monthly_grant",
      referenceId: `local_sub6m_${crypto.randomUUID().slice(0, 6)}`,
      createdAt: now,
    });
    appendAuditLog(state, {
      workspaceId,
      actorId,
      action: "billing.plan_upgraded",
      resourceType: "workspace",
      resourceId: workspaceId,
      summary: `Paid $50.00${paymentNote} — Activated Pro 6-Month Pass ($50 / 6 mo) and granted 3,000 credits`,
    });
  } else {
    state.creditLedger.push({
      id: crypto.randomUUID(),
      workspaceId,
      delta: 100,
      reason: "top_up",
      referenceId: `local_topup_${crypto.randomUUID().slice(0, 6)}`,
      createdAt: now,
    });
    appendAuditLog(state, {
      workspaceId,
      actorId,
      action: "billing.credits_topped_up",
      resourceType: "workspace",
      resourceId: workspaceId,
      summary: `Paid $5.00${paymentNote} — Purchased +100 AI credit top-up pack`,
    });
  }

  await writeState(state, dbPath);
  return {
    workspace,
    creditBalance: getWorkspaceCreditBalance(state, workspaceId),
  };
}

export async function setProjectVisibility(
  projectId: string,
  visibility: "private" | "public",
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
): Promise<{ project: ProjectRecord }> {
  if (shouldUsePostgres(dbPath)) {
    return pgSetProjectVisibility(projectId, visibility, workspaceId, role, actorId);
  }
  assertWorkspacePermission(role, "project:deploy");
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (!project) {
    throw new Error("Project not found.");
  }

  project.visibility = visibility;
  project.updatedAt = new Date().toISOString();

  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.visibility_changed",
    resourceType: "project",
    resourceId: project.id,
    summary: `Set "${project.name}" visibility to ${visibility}`,
  });

  await writeState(state, dbPath);
  return { project };
}

export async function deleteProject(
  projectId: string,
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
): Promise<{ deletedId: string }> {
  if (shouldUsePostgres(dbPath)) {
    return pgDeleteProject(projectId, workspaceId, role, actorId);
  }
  assertWorkspacePermission(role, "project:delete");
  const state = await readState(dbPath);
  const index = state.projects.findIndex(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (index === -1) {
    throw new Error("Project not found.");
  }

  const [removed] = state.projects.splice(index, 1);
  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.deleted",
    resourceType: "project",
    resourceId: projectId,
    summary: `Deleted project "${removed?.name ?? projectId}"`,
  });

  await writeState(state, dbPath);
  return { deletedId: projectId };
}

export async function getPublicProjectPreview(
  projectId: string,
  dbPath = DEFAULT_DB_PATH,
): Promise<{
  id: string;
  name: string;
  versionNumber: number;
  files: ProjectFile[];
} | null> {
  if (shouldUsePostgres(dbPath)) return pgGetPublicProjectPreview(projectId);
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.visibility === "public",
  );
  if (!project) {
    return null;
  }

  const activeVersion =
    project.versions.find((v) => v.versionNumber === project.activeVersionNumber) ??
    project.versions[project.versions.length - 1];
  if (!activeVersion) {
    return null;
  }

  return {
    id: project.id,
    name: project.name,
    versionNumber: activeVersion.versionNumber,
    files: activeVersion.files,
  };
}

export async function cloneUrlIntoProject(
  projectId: string,
  rawUrl: string,
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
  options?: WebsiteCloneOptions,
): Promise<{ project: ProjectRecord; sourceTitle: string; mode: "gemini" | "local_engine" }> {
  if (shouldUsePostgres(dbPath)) {
    return pgCloneUrlIntoProject(projectId, rawUrl, workspaceId, role, actorId, options);
  }
  assertWorkspacePermission(role, "project:edit");
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (!project) {
    throw new Error("Project not found.");
  }

  const cloned = await executeWebsiteClone(rawUrl, options);
  const nextVersion =
    project.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
  const now = new Date().toISOString();

  project.versions.push({
    versionNumber: nextVersion,
    summary: cloned.summary,
    createdAt: now,
    files: cloned.files,
  });
  project.activeVersionNumber = nextVersion;
  project.updatedAt = now;

  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.url_cloned",
    resourceType: "project",
    resourceId: project.id,
    summary: `Cloned layout from ${cloned.sourceUrl ?? rawUrl} into v${nextVersion}`,
  });

  await writeState(state, dbPath);
  return { project, sourceTitle: cloned.sourceTitle, mode: cloned.mode };
}

export async function cloneAppIntoProject(
  projectId: string,
  appTarget: string,
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
  actorId = "user_demo",
  options?: AppCloneOptions,
): Promise<{ project: ProjectRecord; sourceTitle: string; mode: "gemini" | "local_engine" }> {
  if (shouldUsePostgres(dbPath)) {
    return pgCloneAppIntoProject(projectId, appTarget, workspaceId, role, actorId, options);
  }
  assertWorkspacePermission(role, "project:edit");
  const state = await readState(dbPath);
  const project = state.projects.find(
    (p) => p.id === projectId && p.workspaceId === workspaceId,
  );
  if (!project) {
    throw new Error("Project not found.");
  }

  const cloned = await executeAppClone(appTarget, options);
  const nextVersion =
    project.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
  const now = new Date().toISOString();

  project.versions.push({
    versionNumber: nextVersion,
    summary: cloned.summary,
    createdAt: now,
    files: cloned.files,
  });
  project.activeVersionNumber = nextVersion;
  project.updatedAt = now;

  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "project.app_cloned",
    resourceType: "project",
    resourceId: project.id,
    summary: `Cloned app "${cloned.sourceTitle}" into v${nextVersion}`,
  });

  await writeState(state, dbPath);
  return { project, sourceTitle: cloned.sourceTitle, mode: cloned.mode };
}

export async function listWorkspaceMembers(
  workspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  dbPath = DEFAULT_DB_PATH,
): Promise<WorkspaceMemberRecord[]> {
  if (shouldUsePostgres(dbPath)) return pgListWorkspaceMembers(workspaceId, role);
  assertWorkspacePermission(role, "project:read");
  const state = await readState(dbPath);
  return state.members.filter((m) => m.workspaceId === workspaceId);
}

export async function inviteWorkspaceMember(
  input: { email: string; name: string; role: WorkspaceRole },
  workspaceId = DEFAULT_WORKSPACE_ID,
  actorRole: WorkspaceRole = "owner",
  actorId = "user_demo",
  dbPath = DEFAULT_DB_PATH,
): Promise<WorkspaceMemberRecord> {
  if (shouldUsePostgres(dbPath)) {
    return pgInviteWorkspaceMember(input, workspaceId, actorRole, actorId);
  }
  assertWorkspacePermission(actorRole, "workspace:manage_members");
  const state = await readState(dbPath);
  const normalizedEmail = input.email.trim().toLowerCase();

  if (
    state.members.some(
      (m) => m.workspaceId === workspaceId && m.email.toLowerCase() === normalizedEmail,
    )
  ) {
    throw new Error("A member with this email already exists in this workspace.");
  }

  const member: WorkspaceMemberRecord = {
    id: `mem_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId,
    email: normalizedEmail,
    name: input.name.trim(),
    role: input.role,
    createdAt: new Date().toISOString(),
  };

  state.members.push(member);
  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "member.invited",
    resourceType: "workspace_member",
    resourceId: member.id,
    summary: `Invited ${member.email} as ${member.role}`,
  });

  await writeState(state, dbPath);
  return member;
}

export async function updateWorkspaceMemberRole(
  memberId: string,
  nextRole: WorkspaceRole,
  workspaceId = DEFAULT_WORKSPACE_ID,
  actorRole: WorkspaceRole = "owner",
  actorId = "user_demo",
  dbPath = DEFAULT_DB_PATH,
): Promise<WorkspaceMemberRecord> {
  if (shouldUsePostgres(dbPath)) {
    return pgUpdateWorkspaceMemberRole(memberId, nextRole, workspaceId, actorRole, actorId);
  }
  assertWorkspacePermission(actorRole, "workspace:manage_members");
  const state = await readState(dbPath);
  const member = state.members.find(
    (m) => m.id === memberId && m.workspaceId === workspaceId,
  );
  if (!member) {
    throw new Error("Member not found.");
  }

  if (member.role === "owner" && nextRole !== "owner") {
    const ownerCount = state.members.filter(
      (m) => m.workspaceId === workspaceId && m.role === "owner",
    ).length;
    if (ownerCount <= 1) {
      throw new Error("Cannot demote the last workspace owner.");
    }
  }

  member.role = nextRole;
  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "member.role_updated",
    resourceType: "workspace_member",
    resourceId: member.id,
    summary: `Changed ${member.email} role to ${nextRole}`,
  });

  await writeState(state, dbPath);
  return member;
}

export async function removeWorkspaceMember(
  memberId: string,
  workspaceId = DEFAULT_WORKSPACE_ID,
  actorRole: WorkspaceRole = "owner",
  actorId = "user_demo",
  dbPath = DEFAULT_DB_PATH,
): Promise<{ removedId: string }> {
  if (shouldUsePostgres(dbPath)) {
    return pgRemoveWorkspaceMember(memberId, workspaceId, actorRole, actorId);
  }
  assertWorkspacePermission(actorRole, "workspace:manage_members");
  const state = await readState(dbPath);
  const index = state.members.findIndex(
    (m) => m.id === memberId && m.workspaceId === workspaceId,
  );
  if (index === -1) {
    throw new Error("Member not found.");
  }

  const target = state.members[index]!;
  if (target.role === "owner") {
    const ownerCount = state.members.filter(
      (m) => m.workspaceId === workspaceId && m.role === "owner",
    ).length;
    if (ownerCount <= 1) {
      throw new Error("Cannot remove the last workspace owner.");
    }
  }

  state.members.splice(index, 1);
  appendAuditLog(state, {
    workspaceId,
    actorId,
    action: "member.removed",
    resourceType: "workspace_member",
    resourceId: memberId,
    summary: `Removed ${target.email} from workspace`,
  });

  await writeState(state, dbPath);
  return { removedId: memberId };
}

export async function remixPublicProject(
  sourceProjectId: string,
  targetWorkspaceId = DEFAULT_WORKSPACE_ID,
  role: WorkspaceRole = "owner",
  actorId = "user_demo",
  dbPath = DEFAULT_DB_PATH,
): Promise<{ project: ProjectRecord }> {
  if (shouldUsePostgres(dbPath)) {
    return pgRemixPublicProject(sourceProjectId, targetWorkspaceId, role, actorId);
  }
  assertWorkspacePermission(role, "project:create");
  const state = await readState(dbPath);
  const source = state.projects.find(
    (p) => p.id === sourceProjectId && p.visibility === "public",
  );
  if (!source) {
    throw new Error("Public project not found.");
  }

  const activeVersion =
    source.versions.find((v) => v.versionNumber === source.activeVersionNumber) ??
    source.versions[source.versions.length - 1];

  const now = new Date().toISOString();
  const remixed: ProjectRecord = {
    id: `proj_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: targetWorkspaceId,
    name: `${source.name} Remix`,
    slug: slugify(`${source.name} remix`) || "remixed-app",
    description: `Remixed from public app "${source.name}"`,
    framework: source.framework,
    templateId: source.templateId,
    visibility: "private",
    activeVersionNumber: 1,
    createdAt: now,
    updatedAt: now,
    versions: [
      {
        versionNumber: 1,
        summary: `Remixed from ${source.name} (v${activeVersion?.versionNumber ?? 1})`,
        createdAt: now,
        files: (activeVersion?.files ?? []).map((f) => ({ ...f })),
      },
    ],
  };

  state.projects.push(remixed);
  appendAuditLog(state, {
    workspaceId: targetWorkspaceId,
    actorId,
    action: "project.remixed",
    resourceType: "project",
    resourceId: remixed.id,
    summary: `Remixed public project "${source.name}"`,
  });

  await writeState(state, dbPath);
  return { project: remixed };
}

export async function registerUserAccount(
  input: { name: string; email: string; password: string },
  dbPath = DEFAULT_DB_PATH,
): Promise<{
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  role: WorkspaceRole;
}> {
  if (shouldUsePostgres(dbPath)) {
    return pgRegisterUserAccount(input);
  }
  const state = await readState(dbPath);
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();

  if (state.accounts.some((a) => a.email === email)) {
    throw new Error("An account with this email already exists.");
  }

  const now = new Date().toISOString();
  const userId = `user_${crypto.randomUUID().slice(0, 8)}`;
  const wsId = `ws_${crypto.randomUUID().slice(0, 8)}`;

  state.accounts.push({
    id: userId,
    email,
    name,
    passwordHash: hashPassword(input.password),
    createdAt: now,
  });

  state.workspaces.push({
    id: wsId,
    name: `${name}'s Workspace`,
    planTier: "free",
  });

  state.members.push({
    id: `mem_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    email,
    name,
    role: "owner",
    createdAt: now,
  });

  state.creditLedger.push({
    id: crypto.randomUUID(),
    workspaceId: wsId,
    delta: 100,
    reason: "monthly_grant",
    createdAt: now,
  });

  appendAuditLog(state, {
    workspaceId: wsId,
    actorId: userId,
    action: "user.registered",
    resourceType: "user",
    resourceId: userId,
    summary: `Registered account ${email} and provisioned workspace`,
  });

  await writeState(state, dbPath);
  return { userId, email, name, workspaceId: wsId, role: "owner" };
}

export async function authenticateUserAccount(
  input: { email: string; password: string },
  dbPath = DEFAULT_DB_PATH,
): Promise<{
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  role: WorkspaceRole;
}> {
  if (shouldUsePostgres(dbPath)) {
    return pgAuthenticateUserAccount(input);
  }
  const state = await readState(dbPath);
  const email = input.email.trim().toLowerCase();
  const account = state.accounts.find((a) => a.email === email);

  if (!account || !verifyPassword(input.password, account.passwordHash)) {
    if (!account) dummyVerifyPassword(input.password);
    throw new Error("Invalid email or password.");
  }

  const membership = state.members.find((m) => m.email.toLowerCase() === email);
  if (!membership) {
    throw new Error("No workspace membership found for this account.");
  }

  return {
    userId: account.id,
    email: account.email,
    name: account.name,
    workspaceId: membership.workspaceId,
    role: membership.role,
  };
}

export async function resolveUserWorkspaceSwitch(
  email: string,
  targetWorkspaceId: string,
  dbPath = DEFAULT_DB_PATH,
): Promise<{ workspaceId: string; role: WorkspaceRole }> {
  if (shouldUsePostgres(dbPath)) {
    return pgResolveUserWorkspaceSwitch(email, targetWorkspaceId);
  }
  const state = await readState(dbPath);
  const ws = state.workspaces.find((w) => w.id === targetWorkspaceId);
  if (!ws) throw new Error("Workspace not found.");

  const membership = state.members.find(
    (m) => m.workspaceId === ws.id && m.email.toLowerCase() === email.trim().toLowerCase(),
  );
  if (!membership) {
    throw new Error("Forbidden: you are not a member of this workspace.");
  }

  return { workspaceId: ws.id, role: membership.role };
}
