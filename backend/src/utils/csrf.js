import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { CSRF_COOKIE } from "./cookies.js";
import { cookieSecurityOptions } from "./cookieSecurityOptions.js";

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function signNonce(nonce) {
  return createHmac("sha256", env.CSRF_SECRET).update(nonce).digest("base64url");
}

function equalStrings(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function createCsrfToken() {
  const nonce = randomBytes(32).toString("base64url");
  return `${nonce}.${signNonce(nonce)}`;
}

function isAuthenticToken(token) {
  const [nonce, signature, extraPart] = token.split(".");
  return Boolean(
    nonce && signature && !extraPart && equalStrings(signature, signNonce(nonce))
  );
}

export function csrfProtection(request, response, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    return next();
  }

  const origin = request.get("origin");
  const cookieToken = request.cookies?.[CSRF_COOKIE];
  const headerToken = request.get("x-csrf-token");

  const originIsTrusted = Boolean(origin && env.FRONTEND_ORIGINS.includes(origin));
  const tokenMatches = Boolean(
    cookieToken &&
      headerToken &&
      equalStrings(cookieToken, headerToken) &&
      isAuthenticToken(cookieToken)
  );

  if (!originIsTrusted || !tokenMatches) {
    return response.status(403).json({
      success: false,
      error: {
        code: "CSRF_VALIDATION_FAILED",
        message: "Request verification failed. Reload the page and try again."
      }
    });
  }

  return next();
}

export function csrfCookieOptions() {
  return {
    httpOnly: false,
    ...cookieSecurityOptions(env.NODE_ENV, env.COOKIE_SAME_SITE),
    path: "/api",
    maxAge: REFRESH_TOKEN_TTL_MS
  };
}
