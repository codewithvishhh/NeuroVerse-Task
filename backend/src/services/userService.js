import bcrypt from "bcryptjs";
import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/ApiError.js";
import { normalizeEmail } from "../utils/normalizeEmail.js";

const PASSWORD_HASH_COST = 12;

const managedUserSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  userRoles: {
    select: {
      role: {
        select: { id: true, name: true, rank: true, isSystem: true }
      }
    }
  }
};

function toManagedUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status.toLowerCase(),
    roles: user.userRoles
      .map(({ role }) => ({ id: role.id, name: role.name, rank: role.rank }))
      .sort((left, right) => right.rank - left.rank || left.name.localeCompare(right.name)),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function isUniqueConstraintError(error) {
  return error?.code === "P2002";
}

function emailConflict() {
  return new ApiError(409, "EMAIL_ALREADY_EXISTS", "A user with this email already exists.");
}

function userNotFound() {
  return new ApiError(404, "USER_NOT_FOUND", "The requested user was not found.");
}

function forbidden(code, message) {
  return new ApiError(403, code, message);
}

async function lockSuperAdminRole(transaction) {
  // Serialize changes that could remove or grant the last Super Admin role.
  await transaction.$queryRaw`SELECT "id" FROM "roles" WHERE "is_system" = true ORDER BY "id" FOR UPDATE`;
}

async function lockManagedUser(transaction, userId) {
  // Serialize rank checks with role assignment for this target account.
  await transaction.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

async function getActorAuthority(transaction, actorId) {
  const actor = await transaction.user.findFirst({
    where: { id: actorId, deletedAt: null, status: "ACTIVE" },
    select: {
      id: true,
      userRoles: {
        select: {
          role: { select: { rank: true, isSystem: true } }
        }
      }
    }
  });

  if (!actor) {
    throw forbidden("ACTOR_NOT_ACTIVE", "Your account can no longer perform this action.");
  }

  const ranks = actor.userRoles.map(({ role }) => role.rank);
  return {
    id: actor.id,
    highestRank: ranks.length > 0 ? Math.max(...ranks) : 0,
    isSuperAdmin: actor.userRoles.some(({ role }) => role.isSystem)
  };
}

async function getManagedUser(transaction, userId) {
  const user = await transaction.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: managedUserSelect
  });

  if (!user) throw userNotFound();
  return user;
}

function hasSuperAdminRole(user) {
  return user.userRoles.some(({ role }) => role.isSystem);
}

function preventManagingSuperAdmin(actor, target) {
  if (hasSuperAdminRole(target) && !actor.isSuperAdmin) {
    throw forbidden(
      "PROTECTED_SUPER_ADMIN",
      "Only a Super Admin can modify a Super Admin account."
    );
  }
}

function preventManagingHigherRankedUser(actor, target) {
  if (actor.isSuperAdmin) return;

  const targetHighestRank = target.userRoles.reduce(
    (highestRank, { role }) => Math.max(highestRank, role.rank),
    0
  );
  if (targetHighestRank >= actor.highestRank) {
    throw forbidden(
      "TARGET_RANK_EXCEEDS_ACTOR",
      "You cannot manage an account with a higher role rank than your own."
    );
  }
}

function preventSelfPrivilegeChange(actor, target) {
  if (actor.id === target.id) {
    throw forbidden(
      "SELF_PRIVILEGE_CHANGE_BLOCKED",
      "You cannot change your own roles or account status."
    );
  }
}

async function ensureAnotherSuperAdminRemains(transaction, target) {
  const totalSuperAdmins = await transaction.userRole.count({
    where: {
      role: { isSystem: true },
      user: { deletedAt: null }
    }
  });

  if (totalSuperAdmins <= 1) {
    throw new ApiError(409, "LAST_SUPER_ADMIN", "The last Super Admin cannot be removed or demoted.");
  }

  if (target.status === "ACTIVE") {
    const activeSuperAdmins = await transaction.userRole.count({
      where: {
        role: { isSystem: true },
        user: { deletedAt: null, status: "ACTIVE" }
      }
    });

    if (activeSuperAdmins <= 1) {
      throw new ApiError(
        409,
        "LAST_ACTIVE_SUPER_ADMIN",
        "At least one active Super Admin account must remain."
      );
    }
  }
}

function mapStatus(status) {
  return status.toUpperCase();
}

export async function listUsers({ page, pageSize, search, status }) {
  const where = { deletedAt: null };
  if (status) where.status = mapStatus(status);
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } }
    ];
  }

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: managedUserSelect,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.user.count({ where })
  ]);

  return {
    users: users.map(toManagedUser),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize)
    }
  };
}

export async function getUser(userId) {
  return prisma.user
    .findFirst({
      where: { id: userId, deletedAt: null },
      select: managedUserSelect
    })
    .then((user) => {
      if (!user) throw userNotFound();
      return toManagedUser(user);
    });
}

export async function getAssignableRoles(actorId) {
  const actor = await getActorAuthority(prisma, actorId);
  return prisma.role.findMany({
    where: {
      ...(actor.isSuperAdmin
        ? {}
        : { rank: { lt: actor.highestRank }, isSystem: false })
    },
    select: { id: true, name: true, description: true, rank: true },
    orderBy: [{ rank: "desc" }, { name: "asc" }]
  });
}

export async function createUser(actorId, input) {
  const email = normalizeEmail(input.email);
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true }
  });
  if (existingUser) throw emailConflict();

  const passwordHash = await bcrypt.hash(input.password, PASSWORD_HASH_COST);

  try {
    return await prisma.$transaction(async (transaction) => {
      await lockSuperAdminRole(transaction);
      const actor = await getActorAuthority(transaction, actorId);
      const defaultRoles = await transaction.role.findMany({
        where: { isDefault: true },
        select: { id: true, rank: true, isSystem: true },
        take: 2
      });

      if (defaultRoles.length !== 1) {
        throw new Error("Exactly one default registration role must be configured.");
      }

      const [defaultRole] = defaultRoles;
      if (!actor.isSuperAdmin && defaultRole.rank >= actor.highestRank) {
        throw forbidden(
          "ROLE_RANK_EXCEEDS_ACTOR",
          "You cannot create a user with a role higher than your own."
        );
      }
      if (defaultRole.isSystem && !actor.isSuperAdmin) {
        throw forbidden(
          "PROTECTED_SUPER_ADMIN",
          "Only a Super Admin can assign the Super Admin role."
        );
      }

      const createdUser = await transaction.user.create({
        data: { name: input.name.trim(), email, passwordHash }
      });
      await transaction.userRole.create({
        data: { userId: createdUser.id, roleId: defaultRole.id }
      });

      const user = await transaction.user.findUnique({
        where: { id: createdUser.id },
        select: managedUserSelect
      });
      return toManagedUser(user);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw emailConflict();
    throw error;
  }
}

export async function updateUser(actorId, userId, input) {
  const data = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.email !== undefined) data.email = normalizeEmail(input.email);

  try {
    return await prisma.$transaction(async (transaction) => {
      await lockSuperAdminRole(transaction);
      await lockManagedUser(transaction, userId);
      const actor = await getActorAuthority(transaction, actorId);
      const target = await getManagedUser(transaction, userId);
      preventManagingSuperAdmin(actor, target);
      preventManagingHigherRankedUser(actor, target);

      const updated = await transaction.user.update({
        where: { id: target.id },
        data,
        select: managedUserSelect
      });
      return toManagedUser(updated);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw emailConflict();
    throw error;
  }
}

export async function changeUserStatus(actorId, userId, status) {
  return prisma.$transaction(async (transaction) => {
    await lockSuperAdminRole(transaction);
    await lockManagedUser(transaction, userId);
    const actor = await getActorAuthority(transaction, actorId);
    const target = await getManagedUser(transaction, userId);
    preventSelfPrivilegeChange(actor, target);
    preventManagingSuperAdmin(actor, target);
    preventManagingHigherRankedUser(actor, target);

    if (target.status === status) return toManagedUser(target);

    if (hasSuperAdminRole(target) && status !== "active") {
      await ensureAnotherSuperAdminRemains(transaction, target);
    }

    const now = new Date();
    const updated = await transaction.user.update({
      where: { id: target.id },
      data: { status: mapStatus(status) },
      select: managedUserSelect
    });

    if (status !== "active") {
      await transaction.refreshToken.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: now }
      });
    }

    return toManagedUser(updated);
  });
}

export async function deleteUser(actorId, userId) {
  return prisma.$transaction(async (transaction) => {
    await lockSuperAdminRole(transaction);
    await lockManagedUser(transaction, userId);
    const actor = await getActorAuthority(transaction, actorId);
    const target = await getManagedUser(transaction, userId);
    preventSelfPrivilegeChange(actor, target);
    preventManagingSuperAdmin(actor, target);
    preventManagingHigherRankedUser(actor, target);

    if (hasSuperAdminRole(target)) {
      await ensureAnotherSuperAdminRemains(transaction, target);
    }

    const deletedAt = new Date();
    await transaction.user.update({
      where: { id: target.id },
      data: { deletedAt }
    });
    await transaction.refreshToken.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: deletedAt }
    });
    await transaction.passwordReset.updateMany({
      where: { userId: target.id, usedAt: null },
      data: { usedAt: deletedAt }
    });

    return { id: target.id, deletedAt };
  });
}

export async function assignUserRoles(actorId, userId, roleIds) {
  return prisma.$transaction(async (transaction) => {
    await lockSuperAdminRole(transaction);
    await lockManagedUser(transaction, userId);
    const actor = await getActorAuthority(transaction, actorId);
    const target = await getManagedUser(transaction, userId);
    preventSelfPrivilegeChange(actor, target);
    preventManagingSuperAdmin(actor, target);
    preventManagingHigherRankedUser(actor, target);

    const roles = await transaction.role.findMany({
      where: { id: { in: roleIds } },
      select: { id: true, name: true, rank: true, isSystem: true }
    });
    if (roles.length !== roleIds.length) {
      throw new ApiError(404, "ROLE_NOT_FOUND", "One or more selected roles were not found.");
    }

    if (!actor.isSuperAdmin && roles.some((role) => role.rank >= actor.highestRank)) {
      throw forbidden(
        "ROLE_RANK_EXCEEDS_ACTOR",
        "You cannot assign a role higher than your own."
      );
    }

    const addsSuperAdmin = roles.some((role) => role.isSystem);
    const removesSuperAdmin = hasSuperAdminRole(target) && !addsSuperAdmin;
    if (addsSuperAdmin && !actor.isSuperAdmin) {
      throw forbidden(
        "PROTECTED_SUPER_ADMIN",
        "Only a Super Admin can assign the Super Admin role."
      );
    }
    if (removesSuperAdmin) await ensureAnotherSuperAdminRemains(transaction, target);

    await transaction.userRole.deleteMany({ where: { userId: target.id } });
    await transaction.userRole.createMany({
      data: roles.map((role) => ({ userId: target.id, roleId: role.id }))
    });

    const updated = await transaction.user.findUnique({
      where: { id: target.id },
      select: managedUserSelect
    });
    return toManagedUser(updated);
  });
}
