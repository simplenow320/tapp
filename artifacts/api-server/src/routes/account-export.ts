import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { collectUserData, exportAllowed, sendUserExport, type UserExportConfig } from "../lib/userDataExport";

// GET /account/export : the signed-in user downloads their own data as JSON:
// their account, billing status, memberships and activity, plus the full
// content of every project they own (fields, drafts, domains, snapshots, invites).
// Password hashes, API key hashes and invite/session tokens are left out.
export const EXPORT_CONFIG: UserExportConfig = {
  app: "tapp",
  usersTable: "users",
  usersIdColumn: "id",
  ownerColumns: ["user_id", "owner_id", "uploaded_by_user_id"],
};

const router = Router();

router.get("/export", requireAuth, async (req: AuthRequest, res) => {
  const userId = req.userId!;
  if (!exportAllowed(userId)) {
    res.status(429).json({ error: "Please wait a minute before exporting again." });
    return;
  }
  try {
    const { rows } = await pool.query("select id from projects where owner_id = $1", [userId]);
    const data = await collectUserData(pool, userId, EXPORT_CONFIG, [
      { table: "projects", columns: ["project_id"], ids: rows.map((r: { id: number }) => r.id) },
    ]);
    sendUserExport(res, data, "tapp");
  } catch (e) {
    req.log?.error?.({ err: (e as Error).message }, "account export failed");
    res.status(500).json({ error: "Export failed. Please try again." });
  }
});

export default router;
