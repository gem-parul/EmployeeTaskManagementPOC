# ETM Frontend

Angular 21 standalone application for the ETM authentication workflow. It uses reactive forms, lazy-loaded routes, an in-memory access token, and an HttpOnly refresh cookie.

## Run locally

Start and seed the backend first; see [ETMBackend setup](../ETMBackend/README.md). Then, in this directory:

```powershell
npm.cmd install --legacy-peer-deps
npm.cmd start
```

Open `http://localhost:4200`. The API base URL is `http://localhost:3000/api/v1`, configured in `src/environments/environment.ts`. Keep the backend `FRONTEND_ORIGIN` set to `http://localhost:4200`.

## Application routes

- `/login` — sign in, with refresh-session restoration and access-token renewal.
- `/register` — self-service Employee registration; privileged roles are provisioned by an administrator.
- `/forgot-password` and `/reset-password?token=...` — email password reset. Configure SMTP in the backend for delivery.
- `/dashboard` — role-specific dashboard for Admin, Manager, or Employee.
- `/users` and `/departments` — Admin-only organization management.
- `/projects`, `/tasks`, and `/reviews` — project delivery and performance workflows scoped by backend authorization.
- `/reports` — Admin/Manager task reporting and CSV export; department report is Admin-only.
- `/account` — profile and password security settings.

The backend enforces authorization independently of frontend navigation. The API base URL is configured in `src/environments/environment.ts`.
The authorized seeded administrator can select Admin, Manager, or Employee in the header; the selected role applies to the same user's data and resets on page reload.

## Validation

```powershell
npm.cmd run build
npm.cmd test -- --watch=false
```
