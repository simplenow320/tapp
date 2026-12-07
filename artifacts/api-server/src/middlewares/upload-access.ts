import type { NextFunction, Request, Response } from "express";
import { RequestUploadUrlBody } from "@workspace/api-zod";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_UPLOAD_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const UPLOADER_ROLES = new Set(["owner", "admin", "editor"]);

export type ValidatedUploadRequest = ReturnType<typeof RequestUploadUrlBody.parse>;

interface UploadAccessRequest extends Request {
  userId?: number;
  validatedUpload?: ValidatedUploadRequest;
}

export function createUploadAccessMiddleware(
  findProjectRole: (projectId: number, userId: number) => Promise<string | undefined>,
) {
  return async (req: UploadAccessRequest, res: Response, next: NextFunction) => {
    const parsed = RequestUploadUrlBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Missing or invalid required fields" });
      return;
    }

    const { size, contentType, projectId } = parsed.data;
    if (typeof size === "number" && size > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: "File is too large (max 10 MB)" });
      return;
    }
    if (typeof contentType !== "string" || !ALLOWED_UPLOAD_TYPES.has(contentType.toLowerCase())) {
      res.status(415).json({ error: "Unsupported file type. Use PNG, JPEG, GIF, WebP, or AVIF." });
      return;
    }
    if (!req.userId) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }

    const role = await findProjectRole(projectId, req.userId);
    if (!role || !UPLOADER_ROLES.has(role)) {
      res.status(403).json({ error: "You can't upload to this project" });
      return;
    }

    req.validatedUpload = parsed.data;
    next();
  };
}
