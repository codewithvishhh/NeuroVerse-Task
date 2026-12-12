import { z } from "zod";
import { emailSchema, passwordSchema } from "./authValidators.js";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(120, "Name must not exceed 120 characters.")
  .refine((name) => !/[\u0000-\u001f\u007f]/.test(name), "Name contains unsupported characters.");

const idSchema = z.string().uuid("User or role ID must be a UUID.");

function requireMatchingPasswords({ password, confirmPassword }, context) {
  if (password !== confirmPassword) {
    context.addIssue({
      code: "custom",
      path: ["confirmPassword"],
      message: "Passwords do not match."
    });
  }
}

export const userIdParamsSchema = z.object({ id: idSchema }).strict();

export const userListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(120).optional(),
    status: z.enum(["active", "inactive", "suspended"]).optional()
  })
  .strict();

export const createUserSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm the password.").max(128)
  })
  .strict()
  .superRefine(requireMatchingPasswords);

export const updateUserSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional()
  })
  .strict()
  .refine(({ name, email }) => name !== undefined || email !== undefined, {
    message: "Provide a name or email to update."
  });

export const userStatusSchema = z
  .object({ status: z.enum(["active", "inactive", "suspended"]) })
  .strict();

export const assignRolesSchema = z
  .object({
    roleIds: z.array(idSchema).min(1, "Assign at least one role.").max(20)
  })
  .strict()
  .superRefine(({ roleIds }, context) => {
    if (new Set(roleIds).size !== roleIds.length) {
      context.addIssue({
        code: "custom",
        path: ["roleIds"],
        message: "A role can only be assigned once."
      });
    }
  });
