import { z } from "zod";

const email = z.string().trim().email("Enter a valid email address.").max(320).transform((value) => value.toLowerCase());
const password = z.string().min(14, "Use at least 14 characters.").max(128)
  .regex(/[a-z]/, "Add a lowercase letter.").regex(/[A-Z]/, "Add an uppercase letter.")
  .regex(/[0-9]/, "Add a number.").regex(/[^A-Za-z0-9]/, "Add a symbol.");
const name = z.string().trim().min(1, "Name is required.").max(120, "Name must be 120 characters or fewer.")
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "Name contains unsupported characters.");

function passwordsMatch(value, context) {
  if (value.password !== value.confirmPassword) context.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match." });
}

export const loginSchema = z.object({ email, password: z.string().min(1, "Password is required.").max(128) });
export const registerSchema = z.object({ name, email, password, confirmPassword: z.string().min(1, "Confirm your password.").max(128) }).superRefine(passwordsMatch);
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string().min(32).max(128).regex(/^[A-Za-z0-9_-]+$/, "This reset link is invalid."), password, confirmPassword: z.string().min(1, "Confirm your password.").max(128) }).superRefine(passwordsMatch);
export const createUserSchema = registerSchema;
export const editUserSchema = z.object({ name, email });
export const profileSchema = z.object({ name });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1, "Current password is required.").max(128), password, confirmPassword: z.string().min(1, "Confirm your password.").max(128) }).superRefine(passwordsMatch);
export const roleSchema = z.object({ name: z.string().trim().min(1, "Role name is required.").max(120), description: z.string().trim().max(500), rank: z.coerce.number().int().min(-32768).max(32767) });
