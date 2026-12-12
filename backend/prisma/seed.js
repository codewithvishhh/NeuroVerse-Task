import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { Pool } from "pg";
import { z } from "zod";

const seedEnvironmentSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SUPER_ADMIN_NAME: z.string().trim().min(1).max(120),
  SUPER_ADMIN_EMAIL: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
  // A bootstrap credential should already meet the strong-password baseline.
  SUPER_ADMIN_PASSWORD: z
    .string()
    .min(14)
    .regex(/[a-z]/, "must contain a lowercase letter")
    .regex(/[A-Z]/, "must contain an uppercase letter")
    .regex(/[0-9]/, "must contain a number")
    .regex(/[^A-Za-z0-9]/, "must contain a symbol")
});

const environmentResult = seedEnvironmentSchema.safeParse(process.env);

if (!environmentResult.success) {
  console.error("Seed configuration is missing or invalid. Check backend/.env against backend/.env.example.");
  process.exitCode = 1;
} else {
  const environment = environmentResult.data;
  const pool = new Pool({ connectionString: environment.DATABASE_URL, max: 5 });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  const permissions = [
    { key: "dashboard:read", description: "View the dashboard." },
    { key: "profile:read", description: "View the signed-in user's profile." },
    { key: "profile:update", description: "Update the signed-in user's profile." },
    { key: "profile:change_password", description: "Change the signed-in user's password." },
    { key: "user:create", description: "Create user accounts." },
    { key: "user:read", description: "View and search user accounts." },
    { key: "user:update", description: "Update user account details." },
    { key: "user:delete", description: "Soft-delete user accounts." },
    { key: "user:activate", description: "Activate user accounts." },
    { key: "user:deactivate", description: "Deactivate user accounts." },
    { key: "user:suspend", description: "Suspend user accounts." },
    { key: "user:assign_roles", description: "Assign or remove roles on user accounts." },
    { key: "role:create", description: "Create roles." },
    { key: "role:read", description: "View roles and their permissions." },
    { key: "role:update", description: "Update roles." },
    { key: "role:delete", description: "Delete roles that are not protected." },
    { key: "role:assign_permissions", description: "Assign or remove permissions on roles." },
    { key: "permission:read", description: "View available permissions." }
  ];

  const roles = [
    {
      name: "Super Admin",
      description: "Top-level administrator with every seeded permission.",
      rank: 100,
      isSystem: true,
      isDefault: false
    },
    {
      name: "Admin",
      description: "Administrator for day-to-day user and access management.",
      rank: 80,
      isSystem: false,
      isDefault: false
    },
    {
      name: "Manager",
      description: "Manager with read access to user and access directories.",
      rank: 60,
      isSystem: false,
      isDefault: false
    },
    {
      name: "Employee",
      description: "Employee account with dashboard and self-service access.",
      rank: 40,
      isSystem: false,
      isDefault: false
    },
    {
      name: "User",
      description: "Default role for newly registered accounts.",
      rank: 20,
      isSystem: false,
      isDefault: true
    }
  ];

  const selfServicePermissions = [
    "dashboard:read",
    "profile:read",
    "profile:update",
    "profile:change_password"
  ];

  const adminRestrictedPermissions = new Set([
    "role:create",
    "role:update",
    "role:delete",
    "role:assign_permissions"
  ]);

  const permissionsByRole = {
    "Super Admin": permissions.map(({ key }) => key),
    Admin: permissions
      .map(({ key }) => key)
      .filter((key) => !adminRestrictedPermissions.has(key)),
    Manager: [
      ...selfServicePermissions,
      "user:read",
      "role:read",
      "permission:read"
    ],
    Employee: selfServicePermissions,
    User: selfServicePermissions
  };

  async function seedDatabase() {
    const passwordHash = await bcrypt.hash(environment.SUPER_ADMIN_PASSWORD, 12);

    await prisma.$transaction(async (transaction) => {
      const roleIds = new Map();
      const permissionIds = new Map();

      // Keep the registration default aligned with the initial seed definition.
      for (const role of roles) {
        const savedRole = await transaction.role.upsert({
          where: { name: role.name },
          update: { isDefault: role.isDefault },
          create: role
        });
        roleIds.set(role.name, savedRole.id);
      }

      for (const permission of permissions) {
        const savedPermission = await transaction.permission.upsert({
          where: { key: permission.key },
          update: {},
          create: permission
        });
        permissionIds.set(permission.key, savedPermission.id);
      }

      for (const role of roles) {
        if (role.name === "Admin") {
          // Remove these grants from databases that were seeded before this policy.
          await transaction.rolePermission.deleteMany({
            where: {
              roleId: roleIds.get("Admin"),
              permissionId: {
                in: [...adminRestrictedPermissions].map((key) => permissionIds.get(key))
              }
            }
          });
        }

        const rolePermissionRows = permissionsByRole[role.name].map((key) => ({
          roleId: roleIds.get(role.name),
          permissionId: permissionIds.get(key)
        }));

        await transaction.rolePermission.createMany({
          data: rolePermissionRows,
          skipDuplicates: true
        });
      }

      let superAdmin = await transaction.user.findUnique({
        where: { email: environment.SUPER_ADMIN_EMAIL }
      });

      if (!superAdmin) {
        superAdmin = await transaction.user.create({
          data: {
            name: environment.SUPER_ADMIN_NAME,
            email: environment.SUPER_ADMIN_EMAIL,
            passwordHash
          }
        });
      } else {
        const alreadyHasSystemRole = await transaction.userRole.findUnique({
          where: {
            userId_roleId: {
              userId: superAdmin.id,
              roleId: roleIds.get("Super Admin")
            }
          }
        });

        if (!alreadyHasSystemRole) {
          throw new Error(
            "SUPER_ADMIN_EMAIL is already used by a non-Super-Admin account. Choose an unused bootstrap email."
          );
        }
      }

      await transaction.userRole.createMany({
        data: [{ userId: superAdmin.id, roleId: roleIds.get("Super Admin") }],
        skipDuplicates: true
      });
    });

    console.log("Seed complete: roles, permissions, default mappings, and bootstrap administrator are ready.");
  }

  try {
    await seedDatabase();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Database seed failed.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}
