# ETM Backend

NestJS 11 runs on the Express adapter and uses Mongoose with MongoDB Atlas. The API includes role-aware JWT authentication, password operations, protected organization/task/review APIs, dashboards, reports, and MongoDB schemas/indexes.

## Setup

1. Use Node.js 20.11 or later.
2. Sign in to MongoDB Atlas. Under **Database Access**, create a database user with read/write access to the POC database. Under **Network Access**, add your current IP (avoid `0.0.0.0/0`). In **Database**, choose the cluster's **Connect** button, select **Drivers**, and copy its connection string. Replace the username and password placeholders with that database user's credentials and use `ETM-DB` as the database name in the path. URL-encode special characters in the username and password. If a password was shared, rotate it first.
3. Open a PowerShell terminal in this directory and create the configuration file:

   ```powershell
   Copy-Item .env.example .env
   code .env
   ```

   Edit `MONGODB_URI` with the Atlas URI, set `SEED_ADMIN_EMAIL=parul.sahni@geminisolutions.com`, and choose `SEED_ADMIN_PASSWORD`, `SEED_MANAGER_EMAIL`, and `SEED_MANAGER_PASSWORD`. The manager email must differ from the admin email. Passwords must be at least 12 characters with uppercase, lowercase, a number, and a symbol, and no more than 72 UTF-8 bytes. Put seed passwords in single quotes if they contain `#` or spaces. Leave SMTP values empty unless you have an email provider. Keep `FRONTEND_ORIGIN=http://localhost:4200` for local development.

   Generate `JWT_ACCESS_SECRET` locally with the command below and paste its output into `.env`. Never share or commit `.env` or its values.

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

4. Install dependencies if missing, seed once, then start:

   ```powershell
   npm.cmd install
   npm.cmd run seed
   npm.cmd run start:dev
   ```

   Keep this terminal open. Run `npm.cmd run seed` again only when provisioning or updating seed data; existing account passwords are not overwritten. Use a second terminal for the frontend; see [frontend setup](../ETMFrontend/README.md).

The API listens on port 3000 by default. Routes are prefixed with `/api/v1`. `FRONTEND_ORIGIN` must be the Angular origin without a trailing slash. Configure `COOKIE_SECURE=true` under HTTPS. Set SMTP values to enable password reset email; without SMTP, the reset-request endpoint returns a service-unavailable error rather than pretending an email was sent. No manual collection creation is needed: Mongoose creates collections on first write, and the seed script creates declared indexes.

For local POC development only, set `ALLOW_INSECURE_PASSWORD_RESET=true`. The forgot-password page will accept an account email and a new password, update the bcrypt password hash in MongoDB, increment `authVersion`, and revoke existing sessions. This direct mode is deliberately rejected in production and must be replaced with verified email reset or another approved identity-verification flow.

## Authentication routes

| Method | Route | Access |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Public; creates Employee accounts only |
| POST | `/api/v1/auth/login` | Public; returns short-lived JWT and sets HttpOnly refresh cookie |
| GET | `/api/v1/auth/me` | Bearer access token |
| POST | `/api/v1/auth/refresh` | Refresh cookie; rotates and replaces the token |
| POST | `/api/v1/auth/logout` | Revokes refresh session and clears cookie |
| POST | `/api/v1/auth/change-password` | Bearer access token |
| POST | `/api/v1/auth/forgot-password` | Public; generic response to prevent account enumeration |
| POST | `/api/v1/auth/reset-password` | One-time email token |

Use the access token as `Authorization: Bearer <token>` and keep it in memory in the Angular client. Browser clients must set `withCredentials: true` for refresh/logout and use the exact configured CORS origin. Refresh endpoints also check the request Origin; the refresh cookie is HttpOnly, SameSite-configured, and Secure in production. Refresh tokens and reset tokens are random, stored only as SHA-256 hashes, short-lived, and single-use. Passwords are bcrypt-hashed. Render API text through Angular interpolation rather than bypassing Angular's HTML sanitizer. Admin and Manager accounts are provisioned by the seed script; public registration cannot assign privileged roles.

## Application routes

All routes below require a bearer access token unless stated. Lists accept `page`, `limit` (maximum 100), `search`, `sortBy`, `sortOrder`, and supported entity `status` filters.

- `GET/POST/PATCH/DELETE /api/v1/users` — Admin only; user creation can set roles.
- `GET/POST/PATCH/DELETE /api/v1/departments` — reads for authenticated roles; writes Admin only.
- `GET/POST/PATCH/DELETE /api/v1/projects` — results are role-scoped; project writes Admin/Manager with department/ownership checks.
- `GET/POST/PATCH/DELETE /api/v1/tasks` — Employee sees assigned tasks; Manager sees tasks they assigned; writes are scoped to Admin/Manager ownership.
- `GET/POST /api/v1/tasks/:taskId/comments` — only users allowed to access the task.
- `GET/POST/PATCH /api/v1/reviews` — Employees see/create their self-review; Managers see team reviews and create reviews for their department; Admins can manage all.
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read` — recipient only.
- `GET /api/v1/dashboard` — role-specific metrics and data.
- `GET /api/v1/reports/tasks` — Admin or Manager task status report, scoped to Manager's department.
- `GET /api/v1/reports/departments` — Admin-only department report.
- `GET /api/v1/reports/tasks/export` — Admin or Manager CSV export, limited to 10,000 rows and formula-sanitized.

Delete operations archive records rather than physically removing business data. API lists are paginated; MongoDB query filters are built server-side, search strings are escaped, and user-supplied Mongo operators are never accepted as filters.

## Seed data

After setting seed email/password values in `.env`, run:

```powershell
npm.cmd run check:seed
npm.cmd run seed
```

The script idempotently creates Engineering, Human Resources, and Finance departments, Admin and Manager users, and declared collection indexes. Existing accounts are not overwritten. The script never prints credentials.

To enable the role switcher for `parul.sahni@geminisolutions.com`, set that address as `SEED_ADMIN_EMAIL` before running the seed. The seed enables switching only on an active Admin account, and assigns Engineering if that account has no department. It never promotes an existing Employee or Manager; use a new database or have an existing administrator manage the account first. Existing account passwords are not changed by seeding. Never register the administrator account through the public registration page.

The switcher selects an effective role for API requests; the backend verifies the account's stored authorization on every request. It does not impersonate a different user, so Manager and Employee data remain scoped to that same account. A browser reload or new sign-in returns to the assigned Admin role.

## MongoDB collections

`users`, `departments`, `projects`, `tasks`, `taskComments`, `reviews`, and `notifications` use ObjectId references, timestamps, status fields where relevant, soft-delete fields, validation, and query indexes. `authSessions` and `passwordResets` are additional security collections with TTL indexes. Mongoose auto-index creation is disabled in production; apply the declared schema indexes through your deployment/migration process before serving traffic.

The in-memory rate limiter is intended for a single-instance POC; use a shared store for multi-instance deployments. This POC is not a finished production deployment: add monitoring/alerting, operational backups, and integration tests before production use.
