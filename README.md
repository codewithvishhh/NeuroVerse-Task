# NeuroVerse Authentication and RBAC

This repository is being built in phases. Phase 1 provides the workspace,
PostgreSQL schema, migrations, and seed. Phase 2 adds registration, login,
logout, refresh, CSRF protection, and authentication/permission middleware.
Phase 3 adds single-use password reset links delivered by email. Phase 4 adds
user-management APIs and privilege-escalation safeguards. Phase 5 adds role and
permission APIs. Phase 6 adds profile read, profile name update, and password
change APIs. Phase 7 provides the responsive authentication, dashboard, user,
role, permission, and profile frontend.

## Requirements

- Node.js 22.18 or newer
- npm 10 or newer
- Docker Desktop with Compose, or a PostgreSQL database and a user allowed to
  create tables and indexes

## Configure the database and secrets

If you have not created a local environment file, copy the example:

```powershell
Copy-Item backend/.env.example backend/.env
```

If `backend/.env` already exists, keep its database and bootstrap settings, and
add any new variables from `backend/.env.example`. Never commit
`backend/.env`.

Set `POSTGRES_PASSWORD` to the same value as the password portion of
`DATABASE_URL`. Replace the local example with a unique alphanumeric password.
For the initial Super Admin, choose a different unique password with at least
14 characters, including uppercase and lowercase letters, a number, and a
symbol. Registration enforces the same policy.

Generate two different API secrets by running this command twice and putting
each result in a different variable:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Set those values as `ACCESS_TOKEN_SECRET` and `CSRF_SECRET`. For local Vite,
allow both `http://localhost:5173` and `http://127.0.0.1:5173` in
`FRONTEND_ORIGINS`.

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

The second migration adds a default-role marker and refresh-token session IDs.
The seed gives Admin read access to roles and permissions while removing the
`role:create`, `role:update`, `role:delete`, and `role:assign_permissions`
grants. Run the seed again after updating this version so the restricted grants
are removed from an existing development database.

The seed is repeat-safe for Super Admin credentials and adds missing records.
It updates the default-role marker and removes the four restricted Admin grants
to apply the current policy.

The Phase 1 schema already includes the `password_resets` table, so Phase 3
does not require a database migration.

## Run the services

Open two terminals at the repository root. Start the API in the first:

```powershell
npm run dev:backend
```

Start Vite in the second:

```powershell
npm run dev:frontend
```

The frontend reads its API base URL from `frontend/.env` (`VITE_API_URL`). The
default is `http://localhost:4000/api`; copy `frontend/.env.example` if you need
to point it at another local API. The Vite app opens at `http://localhost:5173`.

Check that the API and database are reachable:

```powershell
Invoke-RestMethod http://localhost:4000/health
```

Run the backend regression tests from the repository root:

```powershell
npm --workspace backend test
```

The auth API is under `/api/auth`: `GET /csrf`, `POST /register`, `POST
/login`, `POST /forgot-password`, `POST /reset-password`, `POST /refresh`,
`POST /logout`, and `GET /session`. Mutating requests
require the CSRF cookie and matching `X-CSRF-Token` header. The API uses
consistent `{ success, data }` and `{ success, error }` JSON envelopes.

For a quick login check from PowerShell, fetch a CSRF token and keep the cookie
jar in a web session. Enter the seeded email with surrounding spaces and mixed
case to see that the API trims and lowercases it before login:

```powershell
$webSession = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$csrfResponse = Invoke-RestMethod -Uri http://localhost:4000/api/auth/csrf -WebSession $webSession
$headers = @{
  Origin = "http://127.0.0.1:5173"
  "X-CSRF-Token" = $csrfResponse.data.csrfToken
}
$email = Read-Host "Enter the seeded email with spaces and mixed case"
$password = Read-Host "Super Admin password"
$body = @{ email = $email; password = $password } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:4000/api/auth/login -WebSession $webSession -Headers $headers -ContentType "application/json" -Body $body
Invoke-RestMethod -Uri http://localhost:4000/api/auth/session -WebSession $webSession -Headers @{ Origin = "http://127.0.0.1:5173" }
```

The access and refresh values are set as HTTP-only cookies, not returned in the
JSON body. The access cookie expires after 15 minutes. Refresh tokens are
rotated and stored only as SHA-256 hashes. Logout revokes the complete session
family, so the access cookie from that session is rejected immediately.

## Password reset email

`POST /api/auth/forgot-password` always returns the same message whether or not
the email belongs to an account. Reset tokens are random, stored only as
SHA-256 hashes, and expire after 15 minutes. A new request invalidates prior
reset links for that account. Successful reset consumes the link, changes the
bcrypt password hash, invalidates other reset links, and revokes all of that
user's active refresh-token sessions.

For local development, leave SMTP unset and the API sends through an automatic
Ethereal test account. Ethereal does not deliver to real inboxes; the backend
prints a preview URL after sending, where you can open the message and copy its
reset link. This requires an internet connection. In production, configure
`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and
`MAIL_FROM` in the hosting environment. Never put real credentials in
`.env.example` or commit them.

To request a reset from PowerShell, keep the CSRF cookie and token in a web
session:

```powershell
$webSession = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$csrfResponse = Invoke-RestMethod -Uri http://localhost:4000/api/auth/csrf -WebSession $webSession
$headers = @{
  Origin = "http://127.0.0.1:5173"
  "X-CSRF-Token" = $csrfResponse.data.csrfToken
}
$email = Read-Host "Account email"
$body = @{ email = $email } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:4000/api/auth/forgot-password -WebSession $webSession -Headers $headers -ContentType "application/json" -Body $body
```

Open the Ethereal preview URL printed by the backend, then submit the token
from its reset link with a new strong password. Keep using the `$webSession`
and `$headers` from the request example above:

```powershell
$token = Read-Host "Token from the reset link"
$newPassword = Read-Host "New password (14+ characters, upper/lower/number/symbol)"
$resetBody = @{
  token = $token
  password = $newPassword
  confirmPassword = $newPassword
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:4000/api/auth/reset-password -WebSession $webSession -Headers $headers -ContentType "application/json" -Body $resetBody
```

Reusing the token or allowing it to expire returns `INVALID_RESET_TOKEN`.
The reset pages are part of Phase 7; Phase 3 exposes these API endpoints only.

## User management

Phase 4 adds the protected `/api/users` module:

- `GET /api/users?page=1&pageSize=20&search=&status=` lists non-deleted users
  with pagination, name/email search, and optional active/inactive/suspended
  status filtering.
- `GET /api/users/:id` views one account.
- `POST /api/users` creates an account with the database-configured default
  role.
- `PATCH /api/users/:id` updates name and/or email.
- `PATCH /api/users/:id/status` activates, deactivates, or suspends an account.
- `DELETE /api/users/:id` soft-deletes the account.
- `GET /api/users/assignable-roles` lists roles within the signed-in user's
  rank.
- `PUT /api/users/:id/roles` replaces the target user's role assignments.

Each endpoint checks its database permission. A user cannot change their own
roles or status. Non-Super-Admins cannot modify or assign the Super Admin role;
role assignment also rejects a role whose rank exceeds the actor's. Removing,
deleting, or disabling a Super Admin is blocked if it would leave no usable
Super Admin. Deactivation, suspension, and soft deletion revoke the target's
active sessions. Phase 4 uses the existing schema and does not add a migration.

After signing in with an account that has `user:read`, use its existing
PowerShell web session to check the paginated list:

```powershell
Invoke-RestMethod -Uri "http://localhost:4000/api/users?page=1&pageSize=10&search=admin" -WebSession $webSession -Headers @{ Origin = "http://127.0.0.1:5173" }
```

Creating and updating users, changing status, and assigning roles require the
corresponding permissions shown in the seed data. Mutating requests also require
the CSRF cookie and `X-CSRF-Token` header, as in the auth examples above.

## Roles and permissions

Phase 5 adds protected role and permission endpoints:

- `GET /api/roles?page=1&pageSize=20&search=` lists roles and their permission
  mappings.
- `GET /api/roles/:id` views one role and its permissions.
- `POST /api/roles` creates a role with a name, description, and rank.
- `PATCH /api/roles/:id` updates a role's name, description, or rank.
- `DELETE /api/roles/:id` deletes an unused non-system role.
- `GET /api/permissions` lists the permission records created by the seed.
- `PUT /api/roles/:id/permissions` replaces a role's permission IDs; omitting
  a permission ID removes that grant.

The APIs require `role:read`, `role:create`, `role:update`, `role:delete`,
`permission:read`, and `role:assign_permissions` as appropriate. The seeded
Admin role has only role and permission read access; the Super Admin manages
role mappings. System roles, the default registration role, and roles assigned
to non-deleted users cannot be deleted. Role management checks rank boundaries
and prevents users from changing a role's rank or permissions to elevate their
own account. The system role must retain role and permission administration
access. Phase 5 uses the existing schema and does not add a migration.

After signing in as a user with `role:read` and `permission:read`, use the
existing PowerShell web session to check the read APIs:

```powershell
Invoke-RestMethod -Uri "http://localhost:4000/api/roles?page=1&pageSize=20" -WebSession $webSession -Headers @{ Origin = "http://127.0.0.1:5173" }
Invoke-RestMethod -Uri "http://localhost:4000/api/permissions" -WebSession $webSession -Headers @{ Origin = "http://127.0.0.1:5173" }
```

Role creation, updates, deletion, and permission replacement require the CSRF
token header. Admin requests to those mutation endpoints should return 403 under
the seeded permission mapping.

## Profile

Phase 6 adds these self-service endpoints under `/api/profile`:

- `GET /api/profile` returns the signed-in user's name, email, status, and roles.
- `PATCH /api/profile` updates the signed-in user's name.
- `PATCH /api/profile/password` verifies the current password and changes it
  using the same strong password policy as registration.

The routes require `profile:read`, `profile:update`, and
`profile:change_password` respectively. The target user always comes from the
authenticated session; clients cannot supply another user ID. A successful
password change revokes all refresh-token sessions, invalidates outstanding
password-reset links, and clears the current session cookies, so the user signs
in again. Password changes are rate-limited. Phase 6 uses the existing schema
and does not add a migration.

After signing in, check the profile read and name update with the existing
PowerShell `$webSession` and CSRF `$headers`:

```powershell
Invoke-RestMethod -Uri "http://localhost:4000/api/profile" -WebSession $webSession -Headers @{ Origin = "http://127.0.0.1:5173" }
$profileBody = @{ name = "Updated Profile Name" } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri "http://localhost:4000/api/profile" -WebSession $webSession -Headers $headers -ContentType "application/json" -Body $profileBody
```

Use a throwaway account to verify password change: send `currentPassword`,
`password`, and `confirmPassword` to
`PATCH http://localhost:4000/api/profile/password`. The response should say to
sign in again, and the old session should no longer authenticate.

## Database tools

Use Prisma Studio to inspect the local database:

```powershell
npm run db:studio
```

To stop the local PostgreSQL container while keeping its data:

```powershell
docker compose --env-file backend/.env down
```

## Phase 1 data model

See [the Prisma schema](backend/prisma/schema.prisma),
[the Phase 1 migration](backend/prisma/migrations/20261212010000_init/migration.sql),
[the Phase 2 migration](backend/prisma/migrations/20261212130000_auth_session_security/migration.sql),
and [the ER diagram](backend/prisma/ERD.md).

The registration role is selected through the database's `is_default` flag.
Authentication checks permission keys loaded from the database on every
protected request; role names are included for display only. Inactive and
suspended users are rechecked against PostgreSQL on each authenticated request.

## Deployment notes

For production, set `NODE_ENV=production`, provide database and signing secrets
through the hosting provider, use the exact frontend origin, set
`COOKIE_SAME_SITE=none` when frontend and API are on different sites, and set
`TRUST_PROXY=1` behind one trusted reverse proxy. Production cookies use the
`Secure` flag. `SameSite=None` cookies use `Secure` even when `NODE_ENV` is
`development`, so separate HTTPS frontend and API hosts can share the
authentication cookies during testing. Apply committed migrations with
`npm run db:deploy`. Hosting instructions are completed in Phase 8.
