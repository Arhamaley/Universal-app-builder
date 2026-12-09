import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  AGENCY_WORKSPACE_ID,
  createProject,
  DEFAULT_WORKSPACE_ID,
  inviteWorkspaceMember,
  listWorkspaceMembers,
  remixPublicProject,
  removeWorkspaceMember,
  setProjectVisibility,
  updateWorkspaceMemberRole,
} from "./service";

const tempDirs: string[] = [];

async function makeTempDbPath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "uab-team-test-"));
  tempDirs.push(dir);
  return path.join(dir, "db.json");
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

describe("team RBAC and public project remixing", () => {
  it("allows owners/admins to invite, update roles, and protects the last owner", async () => {
    const dbPath = await makeTempDbPath();

    await expect(
      inviteWorkspaceMember(
        { email: "new@example.com", name: "New Dev", role: "editor" },
        DEFAULT_WORKSPACE_ID,
        "editor",
        "user_editor",
        dbPath,
      ),
    ).rejects.toThrow(/Forbidden/);

    const invited = await inviteWorkspaceMember(
      { email: "new@example.com", name: "New Dev", role: "editor" },
      DEFAULT_WORKSPACE_ID,
      "admin",
      "user_admin",
      dbPath,
    );
    expect(invited.email).toBe("new@example.com");

    const updated = await updateWorkspaceMemberRole(
      invited.id,
      "viewer",
      DEFAULT_WORKSPACE_ID,
      "owner",
      "user_owner",
      dbPath,
    );
    expect(updated.role).toBe("viewer");

    const members = await listWorkspaceMembers(DEFAULT_WORKSPACE_ID, "owner", dbPath);
    const onlyOwner = members.find((m) => m.role === "owner");
    expect(onlyOwner).toBeDefined();

    await expect(
      removeWorkspaceMember(
        onlyOwner!.id,
        DEFAULT_WORKSPACE_ID,
        "owner",
        "user_owner",
        dbPath,
      ),
    ).rejects.toThrow(/last workspace owner/);

    await removeWorkspaceMember(
      invited.id,
      DEFAULT_WORKSPACE_ID,
      "owner",
      "user_owner",
      dbPath,
    );
    const afterRemove = await listWorkspaceMembers(DEFAULT_WORKSPACE_ID, "owner", dbPath);
    expect(afterRemove.some((m) => m.id === invited.id)).toBe(false);
  });

  it("allows remixing only public projects into another workspace", async () => {
    const dbPath = await makeTempDbPath();
    const created = await createProject(
      { name: "Starter Kit", framework: "static_html", templateId: "waitlist-changelog-hub" },
      DEFAULT_WORKSPACE_ID,
      "owner",
      dbPath,
    );

    await expect(
      remixPublicProject(created.project.id, AGENCY_WORKSPACE_ID, "owner", "user_owner", dbPath),
    ).rejects.toThrow(/Public project not found/);

    await setProjectVisibility(
      created.project.id,
      "public",
      DEFAULT_WORKSPACE_ID,
      "owner",
      dbPath,
    );

    const remixed = await remixPublicProject(
      created.project.id,
      AGENCY_WORKSPACE_ID,
      "editor",
      "user_editor",
      dbPath,
    );
    expect(remixed.project.workspaceId).toBe(AGENCY_WORKSPACE_ID);
    expect(remixed.project.visibility).toBe("private");
    expect(remixed.project.name).toBe("Starter Kit Remix");
  });
});
