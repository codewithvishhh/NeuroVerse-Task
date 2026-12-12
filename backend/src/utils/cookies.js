import { env } from "../config/env.js";
import { cookieSecurityOptions } from "./cookieSecurityOptions.js";

export const ACCESS_TOKEN_COOKIE = "accessToken";
export const REFRESH_TOKEN_COOKIE = "refreshToken";
export const CSRF_COOKIE = "csrfToken";

export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const commonOptions = cookieSecurityOptions(env.NODE_ENV, env.COOKIE_SAME_SITE);

export function setSessionCookies(response, { accessToken, refreshToken }) {
  response.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...commonOptions,
    httpOnly: true,
    path: "/api",
    maxAge: ACCESS_TOKEN_TTL_MS
  });

  response.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...commonOptions,
    httpOnly: true,
    path: "/api/auth",
    maxAge: REFRESH_TOKEN_TTL_MS
  });
}

export function clearSessionCookies(response) {
  response.clearCookie(ACCESS_TOKEN_COOKIE, {
    ...commonOptions,
    httpOnly: true,
    path: "/api"
  });
  response.clearCookie(REFRESH_TOKEN_COOKIE, {
    ...commonOptions,
    httpOnly: true,
    path: "/api/auth"
  });
}
