import { z } from "zod";

const idSchema = z.string().uuid("ID must be a UUID.");
const roleNameSchema = z
  .string()
  .trim()
  .min(1, "Role name is required.")
  .max(120, "Role name must not exceed 120 characters.")
  .refine((name) => !/[\u0000-\u001f\u007f]/.test(name), "Role name contains unsupported characters.");
const rankSchema = z.number().int().min(-32768).max(32767);
const descriptionSchema = z.string().trim().max(500).nullable();

export const roleIdParamsSchema = z.object({ id: idSchema }).strict();

export const roleListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(120).optional()
  })
  .strict();

export const createRoleSchema = z
  .object({
    name: roleNameSchema,
    description: descriptionSchema.optional(),
    rank: rankSchema
  })
  .strict();

export const updateRoleSchema = z
  .object({
    name: roleNameSchema.optional(),
    description: descriptionSchema.optional(),
    rank: rankSchema.optional()
  })
  .strict()
  .refine(({ name, description, rank }) =>
    name !== undefined || description !== undefined || rank !== undefined, {
    message: "Provide a name, description, or rank to update."
  });

export const replaceRolePermissionsSchema = z
  .object({ permissionIds: z.array(idSchema).max(100) })
  .strict()
  .superRefine(({ permissionIds }, context) => {
    if (new Set(permissionIds).size !== permissionIds.length) {
      context.addIssue({
        code: "custom",
        path: ["permissionIds"],
        message: "A permission can only be assigned once."
      });
    }
  });
