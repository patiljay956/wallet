import { Router } from "express";
import {
  login,
  logout,
  logoutAll,
  me,
  refresh,
  register,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
  loginLimiter,
  refreshLimiter,
  registerLimiter,
} from "../middlewares/rate-limit.middleware.js";

// Mounted at /api/auth
const authRoutes = Router();
authRoutes.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

authRoutes.post("/register", registerLimiter, register);
authRoutes.post("/login", loginLimiter, login);
authRoutes.post("/refresh", refreshLimiter, refresh);
authRoutes.post("/logout", logout);
authRoutes.post("/logout-all", requireAuth, logoutAll);
authRoutes.get("/me", requireAuth, me);

export default authRoutes;
