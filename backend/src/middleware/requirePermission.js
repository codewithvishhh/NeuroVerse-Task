import { ApiError } from "../utils/ApiError.js";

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
