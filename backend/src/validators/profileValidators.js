import { z } from "zod";
import { passwordSchema } from "./authValidators.js";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(120, "Name must not exceed 120 characters.")
  .refine((name) => !/[\u0000-\u001f\u007f]/.test(name), "Name contains unsupported characters.");

export const updateProfileSchema = z
  .object({ name: nameSchema })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required.").max(128),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password.").max(128)
  })
  .strict()
  .superRefine(({ password, confirmPassword }, context) => {
    if (password !== confirmPassword) {
      context.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match."
      });
    }
  });
