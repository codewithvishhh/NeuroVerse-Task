import assert from "node:assert/strict";
import { test } from "node:test";

// These service tests use an in-memory transaction mock and never connect to
// PostgreSQL. Supply only the required, non-production configuration before
// importing the Prisma singleton.
process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
process.env.ACCESS_TOKEN_SECRET ??= "a".repeat(64);
process.env.CSRF_SECRET ??= "b".repeat(64);
process.env.NODE_ENV ??= "test";

const [{ prisma }, userService] = await Promise.all([
  import("../src/config/prisma.js"),
  import("../src/services/userService.js")
]);

const admin = {
  id: "admin-id",
  userRoles: [{ role: { rank: 80, isSystem: false } }]
};

const highRankTarget = {
  id: "rank-90-target",
  name: "Protected non-system account",
  email: "target@example.test",
  status: "ACTIVE",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  userRoles: [{ role: { id: "rank-90-role", name: "Executive", rank: 90, isSystem: false } }]
};

function makeTransaction(actor, target, roles = []) {
  const writes = [];
  const transaction = {
    $queryRaw: async () => [],
    user: {
      findFirst: async ({ where }) => where.id === actor.id ? actor : where.id === target.id ? target : null,
      findUnique: async () => target,
      update: async ({ data }) => {
        writes.push({ model: "user", operation: "update", data });
        return { ...target, ...data };
      }
    },
    role: {
      findMany: async () => roles
    },
    userRole: {
      count: async () => 0,
      deleteMany: async (args) => writes.push({ model: "userRole", operation: "deleteMany", args }),
      createMany: async (args) => writes.push({ model: "userRole", operation: "createMany", args })
    },
    refreshToken: {
      updateMany: async (args) => writes.push({ model: "refreshToken", operation: "updateMany", args })
    },
    passwordReset: {
      updateMany: async (args) => writes.push({ model: "passwordReset", operation: "updateMany", args })
    }
  };

  return { transaction, writes };
}

async function runWithTransaction(t, transaction, operation) {
  const originalTransaction = prisma.$transaction;
  prisma.$transaction = async (callback) => callback(transaction);
  try {
    return await operation();
  } finally {
    prisma.$transaction = originalTransaction;
  }
}

const forbiddenMutations = [
  ["update", (actorId, targetId) => userService.updateUser(actorId, targetId, { name: "Changed" })],
  ["suspend", (actorId, targetId) => userService.changeUserStatus(actorId, targetId, "suspended")],
  ["deactivate", (actorId, targetId) => userService.changeUserStatus(actorId, targetId, "inactive")],
  ["delete", (actorId, targetId) => userService.deleteUser(actorId, targetId)],
  ["demote", (actorId, targetId) => userService.assignUserRoles(actorId, targetId, ["admin-role"])],
  ["assign roles", (actorId, targetId) => userService.assignUserRoles(actorId, targetId, ["manager-role"])]
];

for (const [action, invoke] of forbiddenMutations) {
  test(`Admin cannot ${action} a rank-90 non-system account and no database writes occur`, async (t) => {
    const { transaction, writes } = makeTransaction(admin, highRankTarget);

    await assert.rejects(
      runWithTransaction(t, transaction, () => invoke(admin.id, highRankTarget.id)),
      (error) => error.statusCode === 403 && error.code === "TARGET_RANK_EXCEEDS_ACTOR"
    );
    assert.deepEqual(writes, []);
  });
}

test("rank hierarchy permits a Manager to act on a lower-ranked account", async (t) => {
  const manager = {
    id: "manager-id",
    userRoles: [{ role: { rank: 60, isSystem: false } }]
  };
  const employee = {
    ...highRankTarget,
    id: "employee-id",
    userRoles: [{ role: { id: "employee-role", name: "Employee", rank: 40, isSystem: false } }]
  };
  const { transaction, writes } = makeTransaction(manager, employee);

  const result = await runWithTransaction(t, transaction, () =>
    userService.updateUser(manager.id, employee.id, { name: "Updated employee" })
  );

  assert.equal(result.name, "Updated employee");
  assert.equal(writes.length, 1);
  assert.equal(writes[0].model, "user");
});

test("Admin cannot update an account with an equal role rank", async (t) => {
  const equalRankTarget = {
    ...highRankTarget,
    id: "equal-rank-target",
    userRoles: [{ role: { id: "admin-role", name: "Admin", rank: 80, isSystem: false } }]
  };
  const { transaction, writes } = makeTransaction(admin, equalRankTarget);

  await assert.rejects(
    runWithTransaction(t, transaction, () =>
      userService.updateUser(admin.id, equalRankTarget.id, { name: "Changed" })
    ),
    (error) => error.statusCode === 403 && error.code === "TARGET_RANK_EXCEEDS_ACTOR"
  );
  assert.deepEqual(writes, []);
});

test("Admin cannot assign a role with an equal rank", async (t) => {
  const employeeTarget = {
    ...highRankTarget,
    id: "employee-target",
    userRoles: [{ role: { id: "employee-role", name: "Employee", rank: 40, isSystem: false } }]
  };
  const equalRole = { id: "admin-role", name: "Admin", rank: 80, isSystem: false };
  const { transaction, writes } = makeTransaction(admin, employeeTarget, [equalRole]);

  await assert.rejects(
    runWithTransaction(t, transaction, () =>
      userService.assignUserRoles(admin.id, employeeTarget.id, [equalRole.id])
    ),
    (error) => error.statusCode === 403 && error.code === "ROLE_RANK_EXCEEDS_ACTOR"
  );
  assert.deepEqual(writes, []);
});

test("A user cannot suspend their own account through user management", async (t) => {
  const { transaction, writes } = makeTransaction(admin, admin);

  await assert.rejects(
    runWithTransaction(t, transaction, () =>
      userService.changeUserStatus(admin.id, admin.id, "suspended")
    ),
    (error) => error.statusCode === 403 && error.code === "SELF_PRIVILEGE_CHANGE_BLOCKED"
  );
  assert.deepEqual(writes, []);
});

test("Super Admin can update a rank-90 non-system account", async (t) => {
  const superAdmin = {
    id: "super-admin-id",
    userRoles: [{ role: { rank: 100, isSystem: true } }]
  };
  const { transaction, writes } = makeTransaction(superAdmin, highRankTarget);

  const result = await runWithTransaction(t, transaction, () =>
    userService.updateUser(superAdmin.id, highRankTarget.id, { name: "Updated by Super Admin" })
  );

  assert.equal(result.name, "Updated by Super Admin");
  assert.equal(writes.length, 1);
  assert.equal(writes[0].model, "user");
});

test("Super Admin can assign the Super Admin role", async (t) => {
  const superAdmin = {
    id: "super-admin-id",
    userRoles: [{ role: { rank: 100, isSystem: true } }]
  };
  const employeeTarget = {
    ...highRankTarget,
    id: "employee-target",
    userRoles: [{ role: { id: "employee-role", name: "Employee", rank: 40, isSystem: false } }]
  };
  const superAdminRole = { id: "super-admin-role", name: "Super Admin", rank: 100, isSystem: true };
  const { transaction, writes } = makeTransaction(superAdmin, employeeTarget, [superAdminRole]);

  const result = await runWithTransaction(t, transaction, () =>
    userService.assignUserRoles(superAdmin.id, employeeTarget.id, [superAdminRole.id])
  );

  assert.equal(result.id, employeeTarget.id);
  assert.equal(writes.length, 2);
  assert.equal(writes[0].operation, "deleteMany");
  assert.equal(writes[1].operation, "createMany");
});
