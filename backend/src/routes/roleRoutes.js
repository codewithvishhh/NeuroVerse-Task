import { Router } from "express";
import {
  createRoleRecord,
  deleteRoleRecord,
  getRoleRecord,
  listRoleRecords,
  replaceRolePermissionRecords,
  updateRoleRecord
} from "../controllers/rolesController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateBody, validateParams, validateQuery } from "../middleware/validateBody.js";
import {
  createRoleSchema,
  replaceRolePermissionsSchema,
  roleIdParamsSchema,
  roleListQuerySchema,
  updateRoleSchema
} from "../validators/roleValidators.js";

export const roleRoutes = Router();

roleRoutes.use(authenticate);
roleRoutes.get("/", requirePermission("role:read"), validateQuery(roleListQuerySchema), listRoleRecords);
roleRoutes.post("/", requirePermission("role:create"), validateBody(createRoleSchema), createRoleRecord);
roleRoutes.get(
  "/:id",
  requirePermission("role:read"),
  validateParams(roleIdParamsSchema),
  getRoleRecord
);
roleRoutes.patch(
  "/:id",
  requirePermission("role:update"),
  validateParams(roleIdParamsSchema),
  validateBody(updateRoleSchema),
  updateRoleRecord
);
roleRoutes.delete(
  "/:id",
  requirePermission("role:delete"),
  validateParams(roleIdParamsSchema),
  deleteRoleRecord
);
roleRoutes.put(
  "/:id/permissions",
  requirePermission("role:assign_permissions"),
  validateParams(roleIdParamsSchema),
  validateBody(replaceRolePermissionsSchema),
  replaceRolePermissionRecords
);
