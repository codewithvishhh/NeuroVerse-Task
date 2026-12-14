import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
process.env.ACCESS_TOKEN_SECRET ??= "a".repeat(64);
process.env.CSRF_SECRET ??= "b".repeat(64);
process.env.NODE_ENV ??= "test";

const [{ prisma }, roleService] = await Promise.all([
  import("../src/config/prisma.js"),
  import("../src/services/roleService.js")
]);

const admin = {
  id: "admin-id",
  userRoles: [{ role: { rank: 80, isSystem: false } }]
};

const adminRole = {
  id: "admin-role",
  name: "Admin",
  rank: 80,
  isSystem: false,
  isDefault: false
};

const superAdminRole = {
  id: "super-admin-role",
  name: "Super Admin",
  rank: 100,
  isSystem: true,
  isDefault: false
};

function makeTransaction(role, { ownsRole = false } = {}) {
  const writes = [];
  const transaction = {
    $queryRaw: async () => [],
    user: {
      findFirst: async () => admin
    },
    role: {
      findUnique: async () => role,
      create: async ({ data }) => {
        writes.push({ model: "role", operation: "create", data });
        return { ...role, ...data, rolePermissions: [] };
      },
      update: async ({ data }) => {
        writes.push({ model: "role", operation: "update", data });
        return { ...role, ...data, rolePermissions: [] };
      },
      delete: async () => writes.push({ model: "role", operation: "delete" })
    },
    userRole: {
      findUnique: async () => (ownsRole ? { userId: admin.id } : null),
      count: async () => 0
    },
    rolePermission: {
      deleteMany: async (args) => writes.push({ model: "rolePermission", operation: "deleteMany", args }),
      createMany: async (args) => writes.push({ model: "rolePermission", operation: "createMany", args })
    },
    permission: {
      findMany: async () => [{ id: "permission-id", key: "user:update" }]
    }
  };
  return { transaction, writes };
}

async function runWithTransaction(transaction, operation) {
  const originalTransaction = prisma.$transaction;
  prisma.$transaction = async (callback) => callback(transaction);
  try {
    return await operation();
  } finally {
    prisma.$transaction = originalTransaction;
  }
}

test("Admin cannot change permissions of its own role", async () => {
  const { transaction, writes } = makeTransaction(adminRole, { ownsRole: true });

  await assert.rejects(
    runWithTransaction(transaction, () =>
      roleService.replaceRolePermissions(admin.id, adminRole.id, ["permission-id"])
    ),
    (error) => error.statusCode === 403 && error.code === "SELF_ROLE_PERMISSION_CHANGE_BLOCKED"
  );
  assert.deepEqual(writes, []);
});

test("Admin cannot edit or delete the Super Admin role", async () => {
  const edit = makeTransaction(superAdminRole);
  await assert.rejects(
    runWithTransaction(edit.transaction, () =>
      roleService.updateRole(admin.id, superAdminRole.id, { name: "Changed" })
    ),
    (error) => error.statusCode === 403 &&
      ["ROLE_RANK_EXCEEDS_ACTOR", "SYSTEM_ROLE_PROTECTED"].includes(error.code)
  );
  assert.deepEqual(edit.writes, []);

  const remove = makeTransaction(superAdminRole);
  await assert.rejects(
    runWithTransaction(remove.transaction, () =>
      roleService.deleteRole(admin.id, superAdminRole.id)
    ),
    (error) => error.statusCode === 403 &&
      ["ROLE_RANK_EXCEEDS_ACTOR", "SYSTEM_ROLE_PROTECTED"].includes(error.code)
  );
  assert.deepEqual(remove.writes, []);
});

test("Admin can create a role with an equal rank", async () => {
  const { transaction, writes } = makeTransaction(adminRole);

  const result = await runWithTransaction(transaction, () =>
    roleService.createRole(admin.id, { name: "Equal Rank", rank: 80 })
  );

  assert.equal(result.name, "Equal Rank");
  assert.equal(writes.length, 1);
  assert.equal(writes[0].operation, "create");
});

test("Admin can edit another role to an equal rank", async () => {
  const lowerRole = { ...adminRole, id: "manager-role", name: "Manager", rank: 60 };
  const { transaction, writes } = makeTransaction(lowerRole);

  const result = await runWithTransaction(transaction, () =>
    roleService.updateRole(admin.id, lowerRole.id, { rank: 80 })
  );

  assert.equal(result.rank, 80);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].operation, "update");
});
