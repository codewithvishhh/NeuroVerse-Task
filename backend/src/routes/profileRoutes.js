import { Router } from "express";
import {
  changePassword,
  getProfile,
  updateProfile
} from "../controllers/profileController.js";
import { authenticate } from "../middleware/authenticate.js";
import { profilePasswordLimiter } from "../middleware/rateLimiters.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody } from "../middleware/validateBody.js";
import { changePasswordSchema, updateProfileSchema } from "../validators/profileValidators.js";

export const profileRoutes = Router();

profileRoutes.use(authenticate);
profileRoutes.get("/", requirePermission("profile:read"), getProfile);
profileRoutes.patch(
  "/",
  requirePermission("profile:update"),
  validateBody(updateProfileSchema),
  updateProfile
);
profileRoutes.patch(
  "/password",
  requirePermission("profile:change_password"),
  profilePasswordLimiter,
  validateBody(changePasswordSchema),
  changePassword
);
