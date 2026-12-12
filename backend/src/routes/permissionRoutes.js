import { Router } from "express";
import { listPermissionRecords } from "../controllers/rolesController.js";
import { authenticate } from "../middleware/authenticate.js";
import { requirePermission } from "../middleware/requirePermission.js";

export const permissionRoutes = Router();

permissionRoutes.use(authenticate);
permissionRoutes.get("/", requirePermission("permission:read"), listPermissionRecords);
