import { Router } from "express";
import { getLogFiles, getLogs } from "../controllers/log.controller.js";

// Mounted at /api/admin/logs (SUPER_ADMIN only)
const logRoutes = Router();

logRoutes.get("/", getLogs);
logRoutes.get("/files", getLogFiles);

export default logRoutes;
