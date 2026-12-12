import bcrypt from "bcryptjs";
import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/ApiError.js";

const PASSWORD_HASH_COST = 12;

const profileSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  userRoles: {
    select: { role: { select: { id: true, name: true } } }
  }
};

function toProfile(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status.toLowerCase(),
    roles: user.userRoles.map(({ role }) => ({ id: role.id, name: role.name }))
  };
}

function accountUnavailable() {
  return new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
}

export async function getOwnProfile(userId) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, status: "ACTIVE" },
    select: profileSelect
  });

  if (!user) throw accountUnavailable();
  return toProfile(user);
}

export async function updateOwnProfile(userId, name) {
  const result = await prisma.user.updateMany({
    where: { id: userId, deletedAt: null, status: "ACTIVE" },
    data: { name: name.trim() }
  });

  if (result.count !== 1) throw accountUnavailable();
  return getOwnProfile(userId);
}

export async function changeOwnPassword(userId, { currentPassword, password }) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, status: "ACTIVE" },
    select: { passwordHash: true }
  });

  if (!user) throw accountUnavailable();

  const currentPasswordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!currentPasswordMatches) {
    throw new ApiError(400, "CURRENT_PASSWORD_INVALID", "The current password is incorrect.");
  }

  if (await bcrypt.compare(password, user.passwordHash)) {
    throw new ApiError(422, "PASSWORD_UNCHANGED", "Choose a password different from your current one.");
  }

  const passwordHash = await bcrypt.hash(password, PASSWORD_HASH_COST);
  const changedAt = new Date();

  await prisma.$transaction(async (transaction) => {
    // Only update if the password has not changed since it was verified.
    const update = await transaction.user.updateMany({
      where: {
        id: userId,
        passwordHash: user.passwordHash,
        deletedAt: null,
        status: "ACTIVE"
      },
      data: { passwordHash }
    });

    if (update.count !== 1) {
      throw new ApiError(409, "PASSWORD_CHANGED_ELSEWHERE", "The password changed during this request. Sign in again.");
    }

    // Changing a credential revokes all sessions and outstanding reset links.
    await transaction.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: changedAt }
    });
    await transaction.passwordReset.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: changedAt }
    });
  });
}
