import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(320, "Email address is too long.")
  .transform((email) => email.toLowerCase());

export const passwordSchema = z
  .string()
  .min(14, "Password must be at least 14 characters.")
  .max(128, "Password must not exceed 128 characters.")
  .regex(/[a-z]/, "Password must contain a lowercase letter.")
  .regex(/[A-Z]/, "Password must contain an uppercase letter.")
  .regex(/[0-9]/, "Password must contain a number.")
  .regex(/[^A-Za-z0-9]/, "Password must contain a symbol.");

const resetTokenSchema = z
  .string()
  .min(32, "The reset token is invalid.")
  .max(128, "The reset token is invalid.")
  .regex(/^[A-Za-z0-9_-]+$/, "The reset token is invalid.");

function requireMatchingPasswords({ password, confirmPassword }, context) {
  if (confirmPassword !== undefined && password !== confirmPassword) {
    context.addIssue({
      code: "custom",
      path: ["confirmPassword"],
      message: "Passwords do not match."
    });
  }
}

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required.")
      .max(120, "Name must not exceed 120 characters.")
      .refine((name) => !/[\u0000-\u001f\u007f]/.test(name), "Name contains unsupported characters."),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password.").max(128).optional()
  })
  .strict()
  .superRefine(requireMatchingPasswords);

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, "Password is required.").max(128)
  })
  .strict();

export const forgotPasswordSchema = z
  .object({ email: emailSchema })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: resetTokenSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password.").max(128)
  })
  .strict()
  .superRefine(requireMatchingPasswords);
