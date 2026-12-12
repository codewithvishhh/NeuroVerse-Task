import { ApiError } from "../utils/ApiError.js";

export function validateBody(schema) {
  return (request, response, next) => {
    const result = schema.safeParse(request.body);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }));

      return next(
        new ApiError(422, "VALIDATION_ERROR", "The request contains invalid fields.", details)
      );
    }

    request.validatedBody = result.data;
    return next();
  };
}
