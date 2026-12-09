import type { WorkspaceRole } from "@/lib/validation/project";

export type WorkspaceAction =
  | "project:read"
  | "project:create"
  | "project:edit"
  | "project:delete"
  | "project:deploy"
  | "workspace:manage_members"
  | "workspace:manage_billing";

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<WorkspaceAction>> = {
  owner: new Set<WorkspaceAction>([
    "project:read",
    "project:create",
    "project:edit",
    "project:delete",
    "project:deploy",
    "workspace:manage_members",
    "workspace:manage_billing",
  ]),
  admin: new Set<WorkspaceAction>([
    "project:read",
    "project:create",
    "project:edit",
    "project:delete",
    "project:deploy",
    "workspace:manage_members",
  ]),
  editor: new Set<WorkspaceAction>([
    "project:read",
    "project:create",
    "project:edit",
    "project:deploy",
  ]),
  viewer: new Set<WorkspaceAction>(["project:read"]),
};

/**
 * Verifies whether a workspace member role is allowed to perform an action.
 */
export function hasWorkspacePermission(
  role: WorkspaceRole,
  action: WorkspaceAction,
): boolean {
  return ROLE_PERMISSIONS[role].has(action);
}

/**
 * Throws an authorization error if the role lacks the required permission.
 */
export function assertWorkspacePermission(
  role: WorkspaceRole,
  action: WorkspaceAction,
): void {
  if (!hasWorkspacePermission(role, action)) {
    throw new Error(`Forbidden: role "${role}" cannot perform "${action}".`);
  }
}
