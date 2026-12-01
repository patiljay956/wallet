import { Router } from "express";
import { getAuditLogs } from "../controllers/audit.controller.js";

// Mounted at /api/admin/audit-logs (SUPER_ADMIN only)
const auditRoutes = Router();

auditRoutes.get("/", getAuditLogs);

export default auditRoutes;
