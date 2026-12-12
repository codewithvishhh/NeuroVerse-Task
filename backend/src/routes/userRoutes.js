import { Router } from "express";
import {
  assignRolesToUser,
  changeUserAccountStatus,
  createUserAccount,
  deleteUserAccount,
  getAssignableUserRoles,
  getUserAccount,
  listUserAccounts,
  updateUserAccount
} from "../controllers/usersController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requirePermission, requireUserStatusPermission } from "../middleware/requirePermission.js";
import { validateBody, validateParams, validateQuery } from "../middleware/validateBody.js";
import {
  assignRolesSchema,
  createUserSchema,
  updateUserSchema,
  userIdParamsSchema,
  userListQuerySchema,
  userStatusSchema
} from "../validators/userValidators.js";

export const userRoutes = Router();

userRoutes.use(authenticate);

userRoutes.get("/", requirePermission("user:read"), validateQuery(userListQuerySchema), listUserAccounts);
userRoutes.post("/", requirePermission("user:create"), validateBody(createUserSchema), createUserAccount);
userRoutes.get("/assignable-roles", requirePermission("user:assign_roles"), getAssignableUserRoles);
userRoutes.get(
  "/:id",
  requirePermission("user:read"),
  validateParams(userIdParamsSchema),
  getUserAccount
);
userRoutes.patch(
  "/:id",
  requirePermission("user:update"),
  validateParams(userIdParamsSchema),
  validateBody(updateUserSchema),
  updateUserAccount
);
userRoutes.patch(
  "/:id/status",
  validateParams(userIdParamsSchema),
  validateBody(userStatusSchema),
  requireUserStatusPermission,
  changeUserAccountStatus
);
userRoutes.delete(
  "/:id",
  requirePermission("user:delete"),
  validateParams(userIdParamsSchema),
  deleteUserAccount
);
userRoutes.put(
  "/:id/roles",
  requirePermission("user:assign_roles"),
  validateParams(userIdParamsSchema),
  validateBody(assignRolesSchema),
  assignRolesToUser
);
