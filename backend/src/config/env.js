import "dotenv/config";
import { z } from "zod";

const secretSchema = z
  .string()
  .min(64, "must contain at least 64 characters")
  .refine((value) => !value.startsWith("REPLACE_"), "must be replaced with a random secret");

const frontendOriginsSchema = z
  .string()
  .default("http://localhost:5173,http://127.0.0.1:5173")
  .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean))
  .pipe(
    z.array(
      z
        .string()
        .url()
        .refine((origin) => new URL(origin).origin === origin, "must be an origin without a path")
    ).min(1)
  );

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().regex(/^postgres(?:ql)?:\/\//, "must be a PostgreSQL URL"),
    ACCESS_TOKEN_SECRET: secretSchema,
    CSRF_SECRET: secretSchema,
    FRONTEND_ORIGINS: frontendOriginsSchema,
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0)
  })
  .superRefine((environment, context) => {
    if (environment.COOKIE_SAME_SITE === "none" && environment.NODE_ENV !== "production") {
      context.addIssue({
        code: "custom",
        path: ["COOKIE_SAME_SITE"],
        message: "none requires production HTTPS cookies"
      });
    }
  });

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  const problems = parsedEnvironment.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid backend environment configuration: ${problems}`);
}

export const env = parsedEnvironment.data;
export const isProduction = env.NODE_ENV === "production";
