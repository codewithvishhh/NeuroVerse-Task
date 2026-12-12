import { ApiError } from "../utils/ApiError.js";

function validateRequestPart(schema, property, resultProperty) {
  return (request, response, next) => {
    const result = schema.safeParse(request[property]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }));

      return next(
        new ApiError(422, "VALIDATION_ERROR", "The request contains invalid fields.", details)
      );
    }

    request[resultProperty] = result.data;
    return next();
  };
}

export const validateBody = (schema) => validateRequestPart(schema, "body", "validatedBody");
export const validateQuery = (schema) => validateRequestPart(schema, "query", "validatedQuery");
export const validateParams = (schema) => validateRequestPart(schema, "params", "validatedParams");
