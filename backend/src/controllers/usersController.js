import {
  assignUserRoles,
  changeUserStatus,
  createUser,
  deleteUser,
  getAssignableRoles,
  getUser,
  listUsers,
  updateUser
} from "../services/userService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function success(response, data, statusCode = 200) {
  return response.status(statusCode).json({ success: true, data });
}

export const listUserAccounts = asyncHandler(async (request, response) => {
  const result = await listUsers(request.validatedQuery);
  return success(response, result);
});

export const getAssignableUserRoles = asyncHandler(async (request, response) => {
  const roles = await getAssignableRoles(request.auth.userId);
  return success(response, { roles });
});

export const getUserAccount = asyncHandler(async (request, response) => {
  const user = await getUser(request.validatedParams.id);
  return success(response, { user });
});

export const createUserAccount = asyncHandler(async (request, response) => {
  const user = await createUser(request.auth.userId, request.validatedBody);
  return success(response, { user }, 201);
});

export const updateUserAccount = asyncHandler(async (request, response) => {
  const user = await updateUser(
    request.auth.userId,
    request.validatedParams.id,
    request.validatedBody
  );
  return success(response, { user });
});

export const changeUserAccountStatus = asyncHandler(async (request, response) => {
  const user = await changeUserStatus(
    request.auth.userId,
    request.validatedParams.id,
    request.validatedBody.status
  );
  return success(response, { user });
});

export const deleteUserAccount = asyncHandler(async (request, response) => {
  const result = await deleteUser(request.auth.userId, request.validatedParams.id);
  return success(response, result);
});

export const assignRolesToUser = asyncHandler(async (request, response) => {
  const user = await assignUserRoles(
    request.auth.userId,
    request.validatedParams.id,
    request.validatedBody.roleIds
  );
  return success(response, { user });
});
