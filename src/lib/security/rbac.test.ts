import { describe, expect, it } from "vitest";
import { assertWorkspacePermission, hasWorkspacePermission } from "./rbac";

describe("workspace RBAC", () => {
  it("grants billing management only to owners", () => {
    expect(hasWorkspacePermission("owner", "workspace:manage_billing")).toBe(true);
    expect(hasWorkspacePermission("admin", "workspace:manage_billing")).toBe(false);
    expect(hasWorkspacePermission("editor", "workspace:manage_billing")).toBe(false);
    expect(hasWorkspacePermission("viewer", "workspace:manage_billing")).toBe(false);
  });

  it("prevents viewers from editing or deleting projects", () => {
    expect(hasWorkspacePermission("viewer", "project:read")).toBe(true);
    expect(hasWorkspacePermission("viewer", "project:edit")).toBe(false);
    expect(() => assertWorkspacePermission("viewer", "project:delete")).toThrow(/Forbidden/);
  });
});
