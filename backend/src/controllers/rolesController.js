import {
  createRole,
  deleteRole,
  getRole,
  listPermissions,
  listRoles,
  replaceRolePermissions,
  updateRole
} from "../services/roleService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function success(response, data, statusCode = 200) {
  return response.status(statusCode).json({ success: true, data });
}

export const listRoleRecords = asyncHandler(async (request, response) => {
  return success(response, await listRoles(request.validatedQuery));
});

export const getRoleRecord = asyncHandler(async (request, response) => {
  const role = await getRole(request.validatedParams.id);
  return success(response, { role });
});

export const createRoleRecord = asyncHandler(async (request, response) => {
  const role = await createRole(request.auth.userId, request.validatedBody);
  return success(response, { role }, 201);
});

export const updateRoleRecord = asyncHandler(async (request, response) => {
  const role = await updateRole(
    request.auth.userId,
    request.validatedParams.id,
    request.validatedBody
  );
  return success(response, { role });
});

export const deleteRoleRecord = asyncHandler(async (request, response) => {
  return success(response, await deleteRole(request.auth.userId, request.validatedParams.id));
});

export const replaceRolePermissionRecords = asyncHandler(async (request, response) => {
  const role = await replaceRolePermissions(
    request.auth.userId,
    request.validatedParams.id,
    request.validatedBody.permissionIds
  );
  return success(response, { role });
});

export const listPermissionRecords = asyncHandler(async (_request, response) => {
  return success(response, { permissions: await listPermissions() });
});
