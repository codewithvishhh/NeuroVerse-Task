import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { health } from "./controllers/authController.js";
import { csrfProtection } from "./utils/csrf.js";
import { asyncHandler } from "./utils/asyncHandler.js";
import { ApiError } from "./utils/ApiError.js";
import { errorHandler, notFound } from "./middleware/errorHandlers.js";
import { authRoutes } from "./routes/authRoutes.js";
import { userRoutes } from "./routes/userRoutes.js";
import { roleRoutes } from "./routes/roleRoutes.js";
import { permissionRoutes } from "./routes/permissionRoutes.js";
import { profileRoutes } from "./routes/profileRoutes.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, false);
      if (env.FRONTEND_ORIGINS.includes(origin)) return callback(null, true);
      return callback(new ApiError(403, "ORIGIN_NOT_ALLOWED", "This origin is not allowed."));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
    maxAge: 600
  })
);
app.use(express.json({ limit: "20kb", strict: true }));
app.use(cookieParser());
app.use(csrfProtection);

app.get("/health", asyncHandler(health));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/permissions", permissionRoutes);
app.use("/api/profile", profileRoutes);
app.use(notFound);
app.use(errorHandler);
