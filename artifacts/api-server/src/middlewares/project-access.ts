import type { NextFunction, Request, Response } from "express";
import { parseIdParam } from "../lib/validation";
import { isScopedProjectMembership, meetsMinimumProjectRole } from "../lib/security-policy";

type ProjectRole = "owner" | "admin" | "editor" | "viewer";
type MinimumProjectRole = ProjectRole;

export interface ProjectMembership {
  projectId: number;
  userId: number;
  role: string;
}

interface ProjectAccessRequest extends Request {
  userId?: number;
  projectRole?: ProjectRole;
}

export function createProjectAccessMiddleware(
  findMembership: (projectId: number, userId: number) => Promise<ProjectMembership | undefined>,
) {
  return function requireProjectAccess(minRole: MinimumProjectRole = "viewer") {
    return async (req: ProjectAccessRequest, res: Response, next: NextFunction) => {
      const projectId = parseIdParam(req.params.projectId);
      if (!projectId) { res.status(400).json({ error: "Invalid project ID" }); return; }
      if (!req.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

      const membership = await findMembership(projectId, req.userId);
      // Same response for "doesn't exist" and "no access" — never leak project existence.
      if (!membership || !isScopedProjectMembership(membership, projectId, req.userId)) {
        res.status(403).json({ error: "Access denied" }); return;
      }

      if (!meetsMinimumProjectRole(membership.role, minRole)) {
        res.status(403).json({ error: `Requires ${minRole} access or higher` }); return;
      }

      req.projectRole = membership.role as ProjectRole;
      next();
    };
  };
}
