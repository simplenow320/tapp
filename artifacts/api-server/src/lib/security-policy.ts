const PROJECT_ROLE_RANK: Record<string, number> = {
  owner: 40,
  admin: 30,
  editor: 20,
  viewer: 10,
};

/**
 * Keep the exact scanner handshake condition in one place so the emitted
 * browser script and regression tests exercise the same origin/source/nonce
 * checks.
 */
export const TRUSTED_BRIDGE_INIT_GUARD =
  "evt.source === window.parent && evt.origin === trustedParentOrigin && " +
  "typeof msg.nonce === 'string' && msg.nonce.length > 0";

export function isScopedProjectMembership(
  membership: { projectId: number; userId: number } | undefined,
  projectId: number,
  userId: number,
): boolean {
  return membership?.projectId === projectId && membership.userId === userId;
}

export function meetsMinimumProjectRole(
  role: string | undefined,
  minimumRole: "viewer" | "editor" | "admin" | "owner",
): boolean {
  return (PROJECT_ROLE_RANK[role ?? ""] ?? 0) >= PROJECT_ROLE_RANK[minimumRole];
}
