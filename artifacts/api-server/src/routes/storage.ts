import { Router, type IRouter, type Request, type Response } from "express";
import { Readable } from "stream";
import { and, eq } from "drizzle-orm";
import {
  RequestUploadUrlResponse,
} from "@workspace/api-zod";
import { db, uploadedObjectsTable, projectUsersTable } from "@workspace/db";
import { ObjectStorageService, ObjectNotFoundError } from "../lib/objectStorage";
import { requireAuth, resolveSessionUser, type AuthRequest } from "../middlewares/auth";
import { createUploadAccessMiddleware, type ValidatedUploadRequest } from "../middlewares/upload-access";
import { logger } from "../lib/logger";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

const requireUploadAccess = createUploadAccessMiddleware(async (projectId, userId) => {
  const memberships = await db
    .select()
    .from(projectUsersTable)
    .where(
      and(
        eq(projectUsersTable.projectId, projectId),
        eq(projectUsersTable.userId, userId),
      ),
    );
  return memberships[0]?.role;
});

/**
 * POST /storage/uploads/request-url
 *
 * Request a presigned URL for file upload.
 * The client sends JSON metadata (name, size, contentType, projectId) — NOT
 * the file. Then uploads directly to the returned presigned URL.
 *
 * Auth-gated AND project-scoped: the signed PUT URL is essentially a write
 * capability against shared GCS storage, so we require a logged-in user who
 * is an editor or higher in the named project. Only raster image types are
 * accepted (no SVG, which can carry script), max 10 MB.
 *
 * We record an `uploaded_objects` row at mint time so reads can later
 * enforce per-project ACLs (see GET /storage/objects/* below).
 */
router.post(
  "/storage/uploads/request-url",
  requireAuth,
  requireUploadAccess,
  async (req: AuthRequest, res: Response) => {
    const { name, size, contentType, projectId } =
      (req as AuthRequest & { validatedUpload: ValidatedUploadRequest }).validatedUpload;

    try {
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

      // Best-effort ownership row. If the insert fails (e.g. the object path
      // somehow already exists from a retried request), we still let the
      // upload proceed — the read path treats missing rows as legacy/public.
      try {
        await db.insert(uploadedObjectsTable).values({
          objectPath,
          projectId,
          uploadedByUserId: req.userId!,
          isPublic: true,
          contentType: typeof contentType === "string" ? contentType : null,
          sizeBytes: typeof size === "number" ? size : null,
        });
      } catch (err) {
        req.log.warn({ err, objectPath, projectId }, "uploaded_objects insert failed");
      }

      res.json(
        RequestUploadUrlResponse.parse({
          uploadURL,
          objectPath,
          metadata: { name, size, contentType, projectId },
        }),
      );
    } catch (error) {
      req.log.error({ err: error }, "Error generating upload URL");
      res.status(500).json({ error: "Failed to generate upload URL" });
    }
  },
);

/**
 * GET /storage/public-objects/*
 *
 * Serve public assets from PUBLIC_OBJECT_SEARCH_PATHS.
 * These are unconditionally public — no authentication or ACL checks.
 * IMPORTANT: Always provide this endpoint when object storage is set up.
 */
router.get("/storage/public-objects/*filePath", async (req: Request, res: Response) => {
  try {
    const raw = req.params.filePath;
    const filePath = Array.isArray(raw) ? raw.join("/") : raw;
    const file = await objectStorageService.searchPublicObject(filePath);
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const response = await objectStorageService.downloadObject(file);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    req.log.error({ err: error }, "Error serving public object");
    res.status(500).json({ error: "Failed to serve public object" });
  }
});

/**
 * GET /storage/objects/*
 *
 * Serve object entities uploaded through `/storage/uploads/request-url`.
 *
 * ACL model:
 *   - Look up the `uploaded_objects` row for this path.
 *   - If it's flagged `isPublic: true` (the current default for editor
 *     image uploads — they MUST be embeddable from any customer site as
 *     `<img src="...">`), serve openly. Object IDs are unguessable UUIDs,
 *     so this matches the implicit S3-presigned-public model in use today.
 *   - If it's flagged `isPublic: false`, require an authenticated user who
 *     is a member of the owning project.
 *   - If no row exists at all, treat as legacy public (so existing image
 *     references in content fields don't suddenly 404 after this rollout).
 */
router.get("/storage/objects/*path", async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const wildcardPath = Array.isArray(raw) ? raw.join("/") : raw;
    const objectPath = `/objects/${wildcardPath}`;

    // ACL check — done before we touch GCS so a forbidden read costs nothing.
    const rows = await db
      .select()
      .from(uploadedObjectsTable)
      .where(eq(uploadedObjectsTable.objectPath, objectPath));
    const owner = rows[0];

    if (owner && !owner.isPublic) {
      const user = await resolveSessionUser(req);
      if (!user) {
        res.status(401).json({ error: "Authentication required" });
        return;
      }
      const membership = await db
        .select()
        .from(projectUsersTable)
        .where(
          and(
            eq(projectUsersTable.projectId, owner.projectId),
            eq(projectUsersTable.userId, user.id),
          ),
        );
      if (membership.length === 0) {
        res.status(403).json({ error: "Access denied" });
        return;
      }
    }

    const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
    const response = await objectStorageService.downloadObject(objectFile);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    // These user-uploaded objects can be opened directly on the app's origin.
    // Keep even legacy/mislabelled active formats in a sandboxed document
    // context instead of letting uploaded markup inherit the dashboard origin.
    res.setHeader(
      "Content-Security-Policy",
      "sandbox; default-src 'none'; img-src data: https:; style-src 'unsafe-inline'",
    );
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (response.body) {
      const nodeStream = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      logger.warn({ err: error }, "Object not found");
      res.status(404).json({ error: "Object not found" });
      return;
    }
    req.log.error({ err: error }, "Error serving object");
    res.status(500).json({ error: "Failed to serve object" });
  }
});

export default router;
