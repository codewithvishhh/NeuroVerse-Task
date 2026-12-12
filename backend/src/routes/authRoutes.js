import { Router } from "express";
import {
  csrf,
  forgotPassword,
  loginAccount,
  logout,
  refresh,
  registerAccount,
  resetPasswordAccount,
  session
} from "../controllers/authController.js";
import { authenticate } from "../middleware/authenticate.js";
import {
  forgotPasswordLimiter,
  loginLimiter,
  refreshLimiter,
  registerLimiter,
  resetPasswordLimiter
} from "../middleware/rateLimiters.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema
} from "../validators/authValidators.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const authRoutes = Router();

authRoutes.get("/csrf", csrf);
authRoutes.post("/register", registerLimiter, validateBody(registerSchema), registerAccount);
authRoutes.post("/login", loginLimiter, validateBody(loginSchema), loginAccount);
authRoutes.post(
  "/forgot-password",
  forgotPasswordLimiter,
  validateBody(forgotPasswordSchema),
  forgotPassword
);
authRoutes.post(
  "/reset-password",
  resetPasswordLimiter,
  validateBody(resetPasswordSchema),
  resetPasswordAccount
);
authRoutes.post("/refresh", refreshLimiter, refresh);
authRoutes.post("/logout", logout);
authRoutes.get(
  "/session",
  authenticate,
  requirePermission("profile:read"),
  asyncHandler(session)
);
