import { Router } from "express";
import {
  csrf,
  loginAccount,
  logout,
  refresh,
  registerAccount,
  session
} from "../controllers/authController.js";
import { authenticate } from "../middleware/authenticate.js";
import { loginLimiter, refreshLimiter, registerLimiter } from "../middleware/rateLimiters.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody } from "../middleware/validateBody.js";
import { loginSchema, registerSchema } from "../validators/authValidators.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const authRoutes = Router();

authRoutes.get("/csrf", csrf);
authRoutes.post("/register", registerLimiter, validateBody(registerSchema), registerAccount);
authRoutes.post("/login", loginLimiter, validateBody(loginSchema), loginAccount);
authRoutes.post("/refresh", refreshLimiter, refresh);
authRoutes.post("/logout", logout);
authRoutes.get(
  "/session",
  authenticate,
  requirePermission("profile:read"),
  asyncHandler(session)
);
