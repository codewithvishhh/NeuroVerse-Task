# NeuroVerse Authentication and RBAC

This repository is being built in phases. Phase 1 provides the npm workspace,
React/Vite/Tailwind shell, PostgreSQL schema, first migration, and database seed.
Authentication APIs and the production UI are added in later phases.

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer
- Docker Desktop with Compose, or a PostgreSQL database and a user allowed to
  create tables and indexes

## Configure the database

From the repository root in PowerShell, create the backend environment file:

```powershell
Copy-Item backend/.env.example backend/.env
```

Edit `backend/.env` with your PostgreSQL connection, local container password,
and one-time bootstrap Super Admin name, email, and password. The password in
`POSTGRES_PASSWORD` must match the password portion of `DATABASE_URL`. For the
local database, replace the example password with a unique alphanumeric value
and use it in both settings. For the Super Admin, use a different unique
password with at least 14 characters, including uppercase and lowercase
letters, a number, and a symbol. Never commit `backend/.env`.

For a local database in Docker, start Docker Desktop, then run this from the
repository root:

```powershell
docker compose --env-file backend/.env up -d postgres
```

The container creates the `neuroverse_auth` database and binds port 5432 only
on your computer. PostgreSQL 17 is supported upstream through November 2029.
For an installed PostgreSQL server, create an empty database named
`neuroverse_auth` and update `DATABASE_URL` to match its connection settings.

## Install and initialize

```powershell
npm install
npm run db:validate
npm run db:generate
npm run db:migrate
npm run db:seed
```

`db:migrate` applies the checked-in migration to the database in
`DATABASE_URL`. `db:seed` creates the five starting roles, permission records,
their default mappings, and the first Super Admin from the environment values.
The seed is safe to rerun: it adds missing records but does not replace existing
passwords or remove permission mappings.

To stop the local PostgreSQL container while keeping its data, run:

```powershell
docker compose --env-file backend/.env down
```

Use Prisma Studio to inspect the local database:

```powershell
npm run db:studio
```

Run the frontend scaffold with:

```powershell
npm run dev:frontend
```

## Phase 1 data model

See [the Prisma schema](backend/prisma/schema.prisma),
[the initial SQL migration](backend/prisma/migrations/20261212010000_init/migration.sql),
and [the ER diagram](backend/prisma/ERD.md).

User email values are stored uniquely. The API phase will trim and lowercase
email addresses before querying so the uniqueness check is case-insensitive at
the application boundary.

Role rank is seed data for future service-layer privilege comparisons. API
authorization will check permission keys loaded from the database, not role
names. The seed gives the Admin role broad management permissions; service
rules in a later phase will still prevent it from modifying Super Admins.

## Deployment notes

For production, provide `DATABASE_URL` and initial Super Admin values through
the hosting provider's secret/environment settings. Apply committed migrations
with `npm run db:deploy`. Run `npm run db:seed` once for a new environment, then
remove the bootstrap password from deployment configuration if the platform
allows it. Production HTTPS, API deployment, and hosting-specific instructions
will be completed in Phase 8.
