import { Router } from "express";
import { requireSuperAdmin } from "../middlewares/auth.middleware.js";
import auditRoutes from "./audit.routes.js";
import healthRouter from "./health.routes.js";
import logRoutes from "./log.routes.js";
import userRoutes from "./user.routes.js";
import walletAdminRoutes from "./wallet-admin.routes.js";

export { default as authRouter } from "./auth.routes.js";

export const publicRouter = Router();
publicRouter.use("/health", healthRouter);

export const adminRouter = Router();
adminRouter.use("/users", requireSuperAdmin, userRoutes);
adminRouter.use("/audit-logs", requireSuperAdmin, auditRoutes);
adminRouter.use("/logs", requireSuperAdmin, logRoutes);
adminRouter.use("/wallet", walletAdminRoutes);

export { default as walletRouter } from "./wallet.routes.js";
