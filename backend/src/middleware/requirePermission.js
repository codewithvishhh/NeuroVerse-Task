import { ApiError } from "../utils/ApiError.js";

const statusPermissionByValue = {
  active: "user:activate",
  inactive: "user:deactivate",
  suspended: "user:suspend"
};

export function requirePermission(permissionKey) {
  return (request, response, next) => {
    if (!request.auth) {
      return next(new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."));
    }

    if (!request.auth.permissions.has(permissionKey)) {
      return next(new ApiError(403, "FORBIDDEN", "You do not have permission to do that."));
    }

    return next();
  };
}

export function requireUserStatusPermission(request, _response, next) {
  const permissionKey = statusPermissionByValue[request.validatedBody?.status];
  if (!permissionKey) {
    return next(new ApiError(422, "VALIDATION_ERROR", "Choose a valid user status."));
  }

  if (!request.auth) {
    return next(new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."));
  }

  if (!request.auth.permissions.has(permissionKey)) {
    return next(new ApiError(403, "FORBIDDEN", "You do not have permission to do that."));
  }

  return next();
}
