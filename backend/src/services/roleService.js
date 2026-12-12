import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/ApiError.js";

const SYSTEM_ROLE_REQUIRED_PERMISSIONS = ["role:read", "permission:read", "role:assign_permissions"];

const roleSelect = {
  id: true,
  name: true,
  description: true,
  rank: true,
  isSystem: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
  rolePermissions: {
    select: {
      permission: { select: { id: true, key: true, description: true } }
    }
  }
};

function toRoleView(role) {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    rank: role.rank,
    isSystem: role.isSystem,
    isDefault: role.isDefault,
    permissions: role.rolePermissions
      .map(({ permission }) => ({ ...permission }))
      .sort((left, right) => left.key.localeCompare(right.key)),
    createdAt: role.createdAt,
    updatedAt: role.updatedAt
  };
}

function isUniqueConstraintError(error) {
  return error?.code === "P2002";
}

function roleNotFound() {
  return new ApiError(404, "ROLE_NOT_FOUND", "The requested role was not found.");
}

function roleNameConflict() {
  return new ApiError(409, "ROLE_NAME_ALREADY_EXISTS", "A role with this name already exists.");
}

function forbidden(code, message) {
  return new ApiError(403, code, message);
}

async function lockSystemRoles(transaction) {
  // Use the same lock as user-management role assignments to serialize hierarchy changes.
  await transaction.$queryRaw`SELECT "id" FROM "roles" WHERE "is_system" = true ORDER BY "id" FOR UPDATE`;
}

async function getActorAuthority(transaction, actorId) {
  const actor = await transaction.user.findFirst({
    where: { id: actorId, deletedAt: null, status: "ACTIVE" },
    select: {
      id: true,
      userRoles: {
        select: { role: { select: { rank: true, isSystem: true } } }
      }
    }
  });

  if (!actor) {
    throw forbidden("ACTOR_NOT_ACTIVE", "Your account can no longer perform this action.");
  }

  const ranks = actor.userRoles.map(({ role }) => role.rank);
  return {
    id: actor.id,
    highestRank: ranks.length ? Math.max(...ranks) : 0,
    isSystem: actor.userRoles.some(({ role }) => role.isSystem)
  };
}

async function getRoleForMutation(transaction, roleId) {
  const role = await transaction.role.findUnique({
    where: { id: roleId },
    select: { id: true, name: true, rank: true, isSystem: true, isDefault: true }
  });
  if (!role) throw roleNotFound();
  return role;
}

function assertCanManageRole(actor, role) {
  if (role.rank > actor.highestRank) {
    throw forbidden("ROLE_RANK_EXCEEDS_ACTOR", "You cannot manage a role higher than your own.");
  }
  if (role.isSystem && !actor.isSystem) {
    throw forbidden("SYSTEM_ROLE_PROTECTED", "Only a Super Admin can manage a system role.");
  }
}

async function actorHasRole(transaction, actorId, roleId) {
  return Boolean(
    await transaction.userRole.findUnique({
      where: { userId_roleId: { userId: actorId, roleId } },
      select: { userId: true }
    })
  );
}

export async function listRoles({ page, pageSize, search }) {
  const where = search ? { name: { contains: search, mode: "insensitive" } } : {};
  const [roles, total] = await prisma.$transaction([
    prisma.role.findMany({
      where,
      select: roleSelect,
      orderBy: [{ rank: "desc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.role.count({ where })
  ]);

  return {
    roles: roles.map(toRoleView),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
  };
}

export async function getRole(roleId) {
  const role = await prisma.role.findUnique({ where: { id: roleId }, select: roleSelect });
  if (!role) throw roleNotFound();
  return toRoleView(role);
}

export async function listPermissions() {
  return prisma.permission.findMany({
    select: { id: true, key: true, description: true, createdAt: true },
    orderBy: { key: "asc" }
  });
}

export async function createRole(actorId, input) {
  try {
    return await prisma.$transaction(async (transaction) => {
      await lockSystemRoles(transaction);
      const actor = await getActorAuthority(transaction, actorId);
      if (input.rank > actor.highestRank) {
        throw forbidden("ROLE_RANK_EXCEEDS_ACTOR", "You cannot create a role higher than your own.");
      }

      const role = await transaction.role.create({
        data: { name: input.name, description: input.description ?? null, rank: input.rank },
        select: roleSelect
      });
      return toRoleView(role);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw roleNameConflict();
    throw error;
  }
}

export async function updateRole(actorId, roleId, input) {
  try {
    return await prisma.$transaction(async (transaction) => {
      await lockSystemRoles(transaction);
      const actor = await getActorAuthority(transaction, actorId);
      const role = await getRoleForMutation(transaction, roleId);
      assertCanManageRole(actor, role);

      if (input.rank !== undefined && input.rank > actor.highestRank) {
        throw forbidden("ROLE_RANK_EXCEEDS_ACTOR", "You cannot set a role higher than your own.");
      }

      if (input.rank !== undefined && input.rank !== role.rank && await actorHasRole(transaction, actorId, role.id)) {
        throw forbidden(
          "SELF_ROLE_CHANGE_BLOCKED",
          "You cannot change the rank of a role assigned to your own account."
        );
      }

      const updated = await transaction.role.update({
        where: { id: role.id },
        data: input,
        select: roleSelect
      });
      return toRoleView(updated);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw roleNameConflict();
    throw error;
  }
}

export async function deleteRole(actorId, roleId) {
  return prisma.$transaction(async (transaction) => {
    await lockSystemRoles(transaction);
    const actor = await getActorAuthority(transaction, actorId);
    const role = await getRoleForMutation(transaction, roleId);
    assertCanManageRole(actor, role);

    if (role.isSystem) {
      throw new ApiError(409, "SYSTEM_ROLE_PROTECTED", "System roles cannot be deleted.");
    }
    if (role.isDefault) {
      throw new ApiError(409, "DEFAULT_ROLE_PROTECTED", "The default registration role cannot be deleted.");
    }
    if (await actorHasRole(transaction, actorId, role.id)) {
      throw forbidden("SELF_ROLE_CHANGE_BLOCKED", "You cannot delete a role assigned to your own account.");
    }

    const assignedUserCount = await transaction.userRole.count({
      where: { roleId: role.id, user: { deletedAt: null } }
    });
    if (assignedUserCount > 0) {
      throw new ApiError(409, "ROLE_IN_USE", "Remove this role from users before deleting it.");
    }

    await transaction.role.delete({ where: { id: role.id } });
    return { id: role.id, name: role.name, deleted: true };
  });
}

export async function replaceRolePermissions(actorId, roleId, permissionIds) {
  return prisma.$transaction(async (transaction) => {
    await lockSystemRoles(transaction);
    const actor = await getActorAuthority(transaction, actorId);
    const role = await getRoleForMutation(transaction, roleId);
    assertCanManageRole(actor, role);

    if (role.isSystem && !actor.isSystem) {
      throw forbidden("SYSTEM_ROLE_PROTECTED", "Only a Super Admin can manage a system role.");
    }
    if (await actorHasRole(transaction, actorId, role.id) && !(actor.isSystem && role.isSystem)) {
      throw forbidden(
        "SELF_ROLE_PERMISSION_CHANGE_BLOCKED",
        "You cannot change the permissions of a role assigned to your own account."
      );
    }

    const permissions = await transaction.permission.findMany({
      where: { id: { in: permissionIds } },
      select: { id: true, key: true }
    });
    if (permissions.length !== permissionIds.length) {
      throw new ApiError(404, "PERMISSION_NOT_FOUND", "One or more selected permissions were not found.");
    }

    if (role.isSystem) {
      const keys = new Set(permissions.map(({ key }) => key));
      const missingRequiredPermissions = SYSTEM_ROLE_REQUIRED_PERMISSIONS.filter((key) => !keys.has(key));
      if (missingRequiredPermissions.length > 0) {
        throw new ApiError(
          409,
          "SYSTEM_ROLE_PERMISSION_REQUIRED",
          "The Super Admin role must keep role:read, permission:read, and role:assign_permissions."
        );
      }
    }

    await transaction.rolePermission.deleteMany({ where: { roleId: role.id } });
    if (permissionIds.length > 0) {
      await transaction.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId: role.id, permissionId }))
      });
    }

    const updated = await transaction.role.findUnique({
      where: { id: role.id },
      select: roleSelect
    });
    return toRoleView(updated);
  });
}
