import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { refreshSession, register, login, revokeRefreshToken } from "../services/authService.js";
import {
  requestPasswordReset,
  resetPassword
} from "../services/passwordResetService.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_COOKIE,
  REFRESH_TOKEN_COOKIE,
  clearSessionCookies,
  setSessionCookies
} from "../utils/cookies.js";
import { createCsrfToken, csrfCookieOptions } from "../utils/csrf.js";

function success(response, data, statusCode = 200) {
  return response.status(statusCode).json({ success: true, data });
}

export const csrf = (_request, response) => {
  const csrfToken = createCsrfToken();
  response.cookie(CSRF_COOKIE, csrfToken, csrfCookieOptions());
  return success(response, { csrfToken });
};

export const registerAccount = asyncHandler(async (request, response) => {
  const user = await register(request.validatedBody);
  return success(response, { user }, 201);
});

export const forgotPassword = asyncHandler(async (request, response) => {
  await requestPasswordReset(request.validatedBody.email);
  response.set("Cache-Control", "no-store");
  return success(response, {
    message: "If an account exists for that email, password reset instructions will be sent."
  });
});

export const resetPasswordAccount = asyncHandler(async (request, response) => {
  await resetPassword(request.validatedBody);
  response.set({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer"
  });
  return success(response, {
    message: "Password reset successfully. You can now sign in with your new password."
  });
});

export const loginAccount = asyncHandler(async (request, response) => {
  const { user, tokens } = await login(request.validatedBody);
  setSessionCookies(response, tokens);
  return success(response, { user });
});

export const refresh = asyncHandler(async (request, response) => {
  try {
    const { user, tokens } = await refreshSession(request.cookies?.[REFRESH_TOKEN_COOKIE]);
    setSessionCookies(response, tokens);
    return success(response, { user });
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.statusCode)) {
      clearSessionCookies(response);
    }
    throw error;
  }
});

export const logout = asyncHandler(async (request, response) => {
  await revokeRefreshToken(request.cookies?.[REFRESH_TOKEN_COOKIE]);
  clearSessionCookies(response);
  return success(response, { message: "Signed out." });
});

export const session = (request, response) => {
  return success(response, { user: request.auth.user });
};

export const health = asyncHandler(async (_request, response) => {
  await prisma.$queryRaw`SELECT 1`;
  return success(response, { status: "ok", environment: env.NODE_ENV });
});
