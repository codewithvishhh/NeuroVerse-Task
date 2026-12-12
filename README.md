# NeuroVerse Authentication and RBAC

This repository is being built in phases. Phase 1 provides the workspace,
PostgreSQL schema, migrations, and seed. Phase 2 adds registration, login,
logout, refresh, CSRF protection, and authentication/permission middleware.
Phase 3 adds single-use password reset links delivered by email. The finished
frontend and management modules are added in later phases.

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

Check that the API and database are reachable:

```powershell
Invoke-RestMethod http://localhost:4000/health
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
`Secure` flag. Apply committed migrations with `npm run db:deploy`. Hosting
instructions are completed in Phase 8.
