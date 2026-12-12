import { createHash, randomBytes, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { env } from "../config/env.js";

const ACCESS_TOKEN_TTL = "15m";
const TOKEN_ISSUER = "neuroverse-auth";
const TOKEN_AUDIENCE = "neuroverse-api";
const accessTokenKey = new TextEncoder().encode(env.ACCESS_TOKEN_SECRET);

export async function createAccessToken(userId, sessionId) {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(TOKEN_ISSUER)
    .setAudience(TOKEN_AUDIENCE)
    .setSubject(userId)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(accessTokenKey);
}

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, accessTokenKey, {
    algorithms: ["HS256"],
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE
  });
  return payload;
}

export function createRefreshToken() {
  return randomBytes(48).toString("base64url");
}

export function hashToken(token) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
