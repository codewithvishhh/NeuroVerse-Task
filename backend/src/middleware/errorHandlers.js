import { ApiError } from "../utils/ApiError.js";

export function notFound(_request, _response, next) {
  next(new ApiError(404, "NOT_FOUND", "The requested endpoint was not found."));
}

export function errorHandler(error, _request, response, next) {
  if (response.headersSent) return next(error);

  let apiError = error;
  if (error?.type === "entity.parse.failed") {
    apiError = new ApiError(400, "INVALID_JSON", "The request body must contain valid JSON.");
  } else if (error?.code === "P2002") {
    apiError = new ApiError(409, "CONFLICT", "A record with those details already exists.");
  } else if (!(error instanceof ApiError)) {
    apiError = new ApiError(500, "INTERNAL_ERROR", "An unexpected server error occurred.");
  }

  if (apiError.statusCode >= 500) {
    console.error(error);
  }

  const errorBody = {
    code: apiError.code,
    message: apiError.message
  };

  if (apiError.details) errorBody.details = apiError.details;

  return response.status(apiError.statusCode).json({ success: false, error: errorBody });
}
