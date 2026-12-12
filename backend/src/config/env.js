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
    SMTP_HOST: z.string().trim().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
    SMTP_USER: z.string().trim().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    MAIL_FROM: z.string().trim().min(3).optional(),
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

    const smtpConfigured = Boolean(
      environment.SMTP_HOST || environment.SMTP_USER || environment.SMTP_PASSWORD
    );
    const smtpComplete = Boolean(
      environment.SMTP_HOST && environment.SMTP_USER && environment.SMTP_PASSWORD
    );

    if (smtpConfigured && !smtpComplete) {
      context.addIssue({
        code: "custom",
        path: ["SMTP_HOST"],
        message: "SMTP_HOST, SMTP_USER, and SMTP_PASSWORD must be configured together"
      });
    }

    if (environment.NODE_ENV === "production" && (!smtpComplete || !environment.MAIL_FROM)) {
      context.addIssue({
        code: "custom",
        path: ["SMTP_HOST"],
        message: "Production requires SMTP credentials and MAIL_FROM"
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
