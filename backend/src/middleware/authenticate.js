import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ACCESS_TOKEN_COOKIE } from "../utils/cookies.js";
import { verifyAccessToken } from "../utils/tokens.js";
import { toPublicUser, userAccessInclude } from "../utils/userView.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function unauthorized() {
  return new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
}

export const authenticate = asyncHandler(async (request, response, next) => {
  const accessToken = request.cookies?.[ACCESS_TOKEN_COOKIE];
  if (!accessToken) throw unauthorized();

  let payload;
  try {
    payload = await verifyAccessToken(accessToken);
  } catch {
    throw unauthorized();
  }

  const userId = payload.sub;
  const sessionId = payload.sid;
  if (typeof userId !== "string" || !uuidPattern.test(userId)) throw unauthorized();
  if (typeof sessionId !== "string" || !uuidPattern.test(sessionId)) throw unauthorized();

  // Status and current database permissions are loaded on every authenticated request.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: userAccessInclude
  });

  if (!user || user.deletedAt) throw unauthorized();

  if (user.status !== "ACTIVE") {
    const isSuspended = user.status === "SUSPENDED";
    throw new ApiError(
      403,
      isSuspended ? "ACCOUNT_SUSPENDED" : "ACCOUNT_INACTIVE",
      isSuspended ? "This account is suspended." : "This account is inactive."
    );
  }

  const activeSession = await prisma.refreshToken.findFirst({
    where: {
      userId,
      sessionId,
      revokedAt: null,
      expiresAt: { gt: new Date() }
    },
    select: { id: true }
  });

  if (!activeSession) throw unauthorized();

  const publicUser = toPublicUser(user);
  request.auth = {
    userId,
    sessionId,
    user: publicUser,
    permissions: new Set(publicUser.permissions)
  };

  return next();
});
