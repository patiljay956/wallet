import { Router } from "express";
import {
  createUser,
  deleteUser,
  getUserById,
  getUsers,
  unlockUser,
  updateUser,
} from "../controllers/user.controller.js";

// Mounted at /api/admin/users (SUPER_ADMIN only)
const userRoutes = Router();

userRoutes.post("/", createUser);
userRoutes.get("/", getUsers);
userRoutes.get("/:id", getUserById);
userRoutes.patch("/:id", updateUser);
userRoutes.delete("/:id", deleteUser);
userRoutes.post("/:id/unlock", unlockUser);

export default userRoutes;
