import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyBillingAction,
  authenticateUserAccount,
  createProject,
  DEFAULT_WORKSPACE_ID,
  deleteProject,
  getProjectById,
  getPublicProjectPreview,
  getWorkspaceOverview,
  registerUserAccount,
  resolveUserWorkspaceSwitch,
  restoreProjectVersion,
  runProjectAiPrompt,
  setProjectVisibility,
} from "./service";

const tempFiles: string[] = [];

async function makeTempDbPath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "uab-test-"));
  const dbPath = path.join(dir, "db.json");
  tempFiles.push(dir);
  return dbPath;
}

afterEach(async () => {
  await Promise.all(
    tempFiles.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

describe("project persistence and credit ledger service", () => {
  it("creates projects, runs AI generation with credit deduction, and restores versions", async () => {
    const dbPath = await makeTempDbPath();
    const previousKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const created = await createProject(
        { name: "Billing Portal", framework: "static_html", templateId: "saas-launch-pad" },
        DEFAULT_WORKSPACE_ID,
        "owner",
        dbPath,
      );
      expect(created.creditBalance).toBe(100);
      expect(created.project.versions).toHaveLength(1);

      const generated = await runProjectAiPrompt(
        created.project.id,
        "Switch to purple theme and add FAQ",
        DEFAULT_WORKSPACE_ID,
        "editor",
        dbPath,
      );
      expect(generated.creditBalance).toBe(95);
      expect(generated.project.activeVersionNumber).toBe(2);
      expect(generated.project.versions).toHaveLength(2);

      const restored = await restoreProjectVersion(
        created.project.id,
        1,
        DEFAULT_WORKSPACE_ID,
        "editor",
        dbPath,
      );
      expect(restored.project.activeVersionNumber).toBe(1);
    } finally {
      if (previousKey !== undefined) {
        process.env.GEMINI_API_KEY = previousKey;
      }
    }
  });

  it("blocks cross-workspace project reads and viewer mutations", async () => {
    const dbPath = await makeTempDbPath();
    const created = await createProject(
      { name: "Isolated App", framework: "static_html" },
      DEFAULT_WORKSPACE_ID,
      "owner",
      dbPath,
    );

    await expect(
      getProjectById(created.project.id, "ws_other_tenant", "owner", dbPath),
    ).rejects.toThrow(/not found/i);

    await expect(
      runProjectAiPrompt(created.project.id, "Add FAQ", DEFAULT_WORKSPACE_ID, "viewer", dbPath),
    ).rejects.toThrow(/Forbidden/);
  });

  it("allows only owners to upgrade plans or purchase credit top-ups", async () => {
    const dbPath = await makeTempDbPath();

    await expect(
      applyBillingAction("topup_100", DEFAULT_WORKSPACE_ID, "editor", "user_editor", dbPath),
    ).rejects.toThrow(/Forbidden/);

    const upgraded = await applyBillingAction(
      "upgrade_pro",
      DEFAULT_WORKSPACE_ID,
      "owner",
      "user_owner",
      dbPath,
    );
    expect(upgraded.workspace.planTier).toBe("pro");
    expect(upgraded.creditBalance).toBe(600);

    const overview = await getWorkspaceOverview(DEFAULT_WORKSPACE_ID, "owner", dbPath);
    expect(overview.auditLogs.some((log) => log.action === "billing.plan_upgraded")).toBe(true);

    const semiannual = await applyBillingAction(
      "upgrade_pro_semiannual",
      DEFAULT_WORKSPACE_ID,
      "owner",
      "user_owner",
      dbPath,
    );
    expect(semiannual.workspace.planTier).toBe("pro_6m");
    expect(semiannual.creditBalance).toBe(3600);
  });

  it("controls public preview visibility and enforces delete permissions", async () => {
    const dbPath = await makeTempDbPath();
    const created = await createProject(
      { name: "Public Portfolio", framework: "static_html", templateId: "saas-launch-pad" },
      DEFAULT_WORKSPACE_ID,
      "owner",
      dbPath,
    );

    expect(await getPublicProjectPreview(created.project.id, dbPath)).toBeNull();

    await setProjectVisibility(
      created.project.id,
      "public",
      DEFAULT_WORKSPACE_ID,
      "editor",
      dbPath,
    );
    const preview = await getPublicProjectPreview(created.project.id, dbPath);
    expect(preview).not.toBeNull();
    expect(preview?.name).toBe("Public Portfolio");

    await expect(
      deleteProject(created.project.id, DEFAULT_WORKSPACE_ID, "editor", dbPath),
    ).rejects.toThrow(/Forbidden/);

    const deleted = await deleteProject(
      created.project.id,
      DEFAULT_WORKSPACE_ID,
      "owner",
      dbPath,
    );
    expect(deleted.deletedId).toBe(created.project.id);
    expect(await getPublicProjectPreview(created.project.id, dbPath)).toBeNull();
  });

  it("registers and authenticates users with scrypt and blocks unauthorized workspace switches", async () => {
    const dbPath = await makeTempDbPath();

    const reg = await registerUserAccount(
      { name: "Sam Lee", email: "sam@example.com", password: "Password123!" },
      dbPath,
    );
    expect(reg.role).toBe("owner");

    const auth = await authenticateUserAccount(
      { email: "sam@example.com", password: "Password123!" },
      dbPath,
    );
    expect(auth.workspaceId).toBe(reg.workspaceId);

    await expect(
      authenticateUserAccount({ email: "sam@example.com", password: "WrongPassword" }, dbPath),
    ).rejects.toThrow(/Invalid email or password/);

    await expect(
      resolveUserWorkspaceSwitch("sam@example.com", DEFAULT_WORKSPACE_ID, dbPath),
    ).rejects.toThrow(/Forbidden/);

    await expect(
      getWorkspaceOverview("ws_nonexistent_id", "owner", dbPath),
    ).rejects.toThrow(/Workspace not found/);
  });
});
