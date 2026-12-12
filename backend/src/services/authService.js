import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/ApiError.js";
import { createAccessToken, createRefreshToken, hashToken } from "../utils/tokens.js";
import { normalizeEmail } from "../utils/normalizeEmail.js";
import { toPublicUser, userAccessInclude } from "../utils/userView.js";

const PASSWORD_HASH_COST = 12;
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Keep failed logins for unknown emails close to the cost of a real password check.
const dummyPasswordHash = bcrypt.hash(randomBytes(32).toString("hex"), PASSWORD_HASH_COST);

function invalidCredentials() {
  return new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
}

function accountStatusError(status) {
  if (status === "SUSPENDED") {
    return new ApiError(403, "ACCOUNT_SUSPENDED", "This account is suspended.");
  }

  return new ApiError(403, "ACCOUNT_INACTIVE", "This account is inactive.");
}

function isUniqueConstraintError(error) {
  return error?.code === "P2002";
}

async function createSession(userId) {
  const sessionId = randomUUID();
  const refreshToken = createRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

  await prisma.refreshToken.create({
    data: {
      userId,
      sessionId,
      tokenHash: hashToken(refreshToken),
      expiresAt
    }
  });

  const accessToken = await createAccessToken(userId, sessionId);
  return { accessToken, refreshToken };
}

export async function register(input) {
  const email = normalizeEmail(input.email);
  const existingUser = await prisma.user.findUnique({ where: { email } });

  if (existingUser) {
    throw new ApiError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(input.password, PASSWORD_HASH_COST);

  try {
    const user = await prisma.$transaction(async (transaction) => {
      // The default role is selected from database configuration, not a role name in auth logic.
      const defaultRoles = await transaction.role.findMany({
        where: { isDefault: true },
        take: 2
      });
      if (defaultRoles.length !== 1) {
        throw new Error("Exactly one default registration role must be configured.");
      }
      const [defaultRole] = defaultRoles;

      const createdUser = await transaction.user.create({
        data: {
          name: input.name.trim(),
          email,
          passwordHash
        }
      });

      await transaction.userRole.create({
        data: { userId: createdUser.id, roleId: defaultRole.id }
      });

      return transaction.user.findUnique({
        where: { id: createdUser.id },
        include: userAccessInclude
      });
    });

    return toPublicUser(user);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists.");
    }
    throw error;
  }
}

export async function login(input) {
  const email = normalizeEmail(input.email);
  const user = await prisma.user.findUnique({
    where: { email },
    include: userAccessInclude
  });

  const passwordHash = user?.passwordHash ?? (await dummyPasswordHash);
  const passwordMatches = await bcrypt.compare(input.password, passwordHash);

  if (!user || user.deletedAt || !passwordMatches) {
    throw invalidCredentials();
  }

  if (user.status !== "ACTIVE") {
    throw accountStatusError(user.status);
  }

  const tokens = await createSession(user.id);
  return { user: toPublicUser(user), tokens };
}

async function revokeSession(userId, sessionId) {
  await prisma.refreshToken.updateMany({
    where: { userId, sessionId, revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

export async function refreshSession(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Sign in again.");
  }

  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawRefreshToken) },
    include: { user: { include: userAccessInclude } }
  });

  if (!storedToken) {
    throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Sign in again.");
  }

  if (storedToken.revokedAt) {
    // Reuse of an already rotated token invalidates the remaining token family.
    await revokeSession(storedToken.userId, storedToken.sessionId);
    throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Sign in again.");
  }

  const now = new Date();
  if (storedToken.expiresAt <= now) {
    await revokeSession(storedToken.userId, storedToken.sessionId);
    throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Sign in again.");
  }

  const user = storedToken.user;
  if (user.deletedAt) {
    await revokeSession(storedToken.userId, storedToken.sessionId);
    throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Sign in again.");
  }

  if (user.status !== "ACTIVE") {
    await revokeSession(storedToken.userId, storedToken.sessionId);
    throw accountStatusError(user.status);
  }

  const refreshToken = createRefreshToken();
  const accessToken = await createAccessToken(storedToken.userId, storedToken.sessionId);

  await prisma.$transaction(async (transaction) => {
    const rotation = await transaction.refreshToken.updateMany({
      where: {
        id: storedToken.id,
        revokedAt: null,
        expiresAt: { gt: now }
      },
      data: { revokedAt: now }
    });

    if (rotation.count !== 1) {
      throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Sign in again.");
    }

    await transaction.refreshToken.create({
      data: {
        userId: storedToken.userId,
        sessionId: storedToken.sessionId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS)
      }
    });
  });

  return { user: toPublicUser(user), tokens: { accessToken, refreshToken } };
}

export async function revokeRefreshToken(rawRefreshToken) {
  if (!rawRefreshToken) return;

  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawRefreshToken) },
    select: { userId: true, sessionId: true }
  });

  if (storedToken) {
    await revokeSession(storedToken.userId, storedToken.sessionId);
  }
}
