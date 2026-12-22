# OMS — Order Management System

A multi-tenant order management application for businesses. Each tenant shares the same Supabase PostgreSQL schema, with tenant-owned records scoped by `business_id`. The application has a React web client and a TypeScript/Express API.

## Contents

- [Architecture](#architecture)
- [Repository structure](#repository-structure)
- [Roles and access](#roles-and-access)
- [Database](#database)
- [Requirements](#requirements)
- [Local development](#local-development)
- [API reference](#api-reference)
- [Tests and quality checks](#tests-and-quality-checks)
- [Production deployment](#production-deployment)
- [Security notes](#security-notes)

## Architecture

| Layer | Implementation |
| --- | --- |
| Web client | React 19, TypeScript, Tailwind CSS, React Router |
| Frontend bundler/dev server | **Parcel 2** |
| Client data and state | TanStack Query, Zustand, Axios |
| API | Node.js, TypeScript, Express |
| Authentication and database | Supabase Auth and Supabase-hosted PostgreSQL |
| Request validation | Zod |
| Backend tests | Vitest and Supertest |

The browser authenticates through Supabase Auth and sends its access token to the API. The API verifies the token, loads the user profile, and derives the user's role and business context. The client never chooses the tenant `business_id`. Controllers delegate business operations to services; services query Supabase and return tenant-scoped data. The API also applies role checks, validates request data, and returns JSON responses in a consistent success/error envelope.

The platform administrator is separate from business users. Platform operations are limited to managing business accounts; platform administrators do not have access to tenant orders.

## Repository structure

```text
.
├── backend/
│   ├── scripts/              # Business and admin provisioning/management CLIs
│   ├── src/
│   │   ├── controllers/      # HTTP request handlers
│   │   ├── db/               # Supabase client, schema SQL, migrations
│   │   ├── middleware/       # Authentication and role checks
│   │   ├── routes/           # API route definitions
│   │   ├── services/         # Business logic and data access
│   │   ├── types/            # API and domain types
│   │   └── utils/            # Shared helpers
│   └── tests/                # API and integration tests
└── frontend/
    ├── public/               # Static public assets
    └── src/
        ├── components/       # Shared UI and navigation
        ├── hooks/            # Notification/realtime hooks
        ├── lib/              # HTTP clients, auth access, query client
        ├── pages/            # Business and platform screens
        ├── stores/           # Zustand auth stores
        └── types/            # Frontend types
```

## Roles and access

Business roles:

| Role | Web pages | API capabilities |
| --- | --- | --- |
| `admin` | Dashboard, orders, reports, customers, users, notifications, settings | Full business access; manage users; view order audit trail; export reports |
| `clerk` | Dashboard, orders, customers, notifications, settings | Work with orders subject to ownership rules; manage operational notifications/reminders |
| `viewer` | Customer directory and settings | Read-only business order/customer data through permitted API routes |

The frontend restricts page navigation, but API middleware and service-level tenant scoping remain authoritative. The platform `superadmin` authenticates separately and can list/view, suspend, and reactivate businesses.

Order states are `pending`, `confirmed`, `dispatched`, `delivered`, and `cancelled`. Delivered and cancelled orders cannot be edited. Order changes are audited.

## Database

The current multi-tenant schema is [backend/src/db/schema2.sql](./backend/src/db/schema2.sql). It defines:

- `businesses` — tenant records, order prefixes, and suspension status.
- `platform_admins` — platform operator profiles, separate from business users.
- `users` — business-scoped profiles linked to Supabase Auth.
- `orders` — business-scoped orders and generated totals.
- `audit_logs` — immutable order-change history.
- `order_counters` — atomic per-business, per-year order number sequences.

The schema also defines indexes, row-level security policies, audit-log immutability triggers, and the atomic `fn_next_order_number` function. The older [backend/src/db/schema.sql](./backend/src/db/schema.sql) is a legacy, pre-multi-tenant schema; use `schema2.sql` for a fresh installation. Review the SQL and back up existing databases before applying schema changes.

Business suspension prevents access to protected business API routes while retaining business data. Tenant-scoped API operations use the authenticated user's business context, not a client-supplied tenant ID.

## Requirements

- Node.js (an active LTS release) and npm.
- A Supabase project with PostgreSQL and Supabase Auth enabled.
- The repository's database schema installed in that Supabase project.

## Local development

### 1. Configure Supabase

For a new database, review and apply `backend/src/db/schema2.sql` in the Supabase SQL editor. Provision a business administrator using the provided CLI after setting up the environment variables below.

Create `backend/.env`:

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
CLIENT_URL=http://127.0.0.1:5173
PORT=5000
NODE_ENV=development
```

`SUPABASE_SERVICE_ROLE_KEY` is a backend secret. Never expose it to the browser or commit it to source control. `CLIENT_URL` configures the browser origin permitted by the API's CORS policy.

### 2. Start the API

```bash
cd backend
npm install
npm run dev
```

The API runs at `http://localhost:5000` by default. Check `http://localhost:5000/health` for its health response.

### 3. Configure and start the frontend

Create `frontend/.env`:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_API_URL=http://localhost:5000/api
```

Only the Supabase public URL/key belong in frontend configuration. The API URL is optional for local development; if omitted, the client uses `http://localhost:5000/api`.

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

### Parcel commands

The frontend uses **Parcel** for both development and production builds:

- `npm run dev` — serves the app using `parcel serve` on port `5173`.
- `npm run build` — clears the previous `dist/`, type-checks with `tsc`, then runs `parcel build` into `dist/`.
- `npm run clean` — removes the generated `dist/` directory.
- `npm run lint` — runs ESLint across the frontend project.

Run these commands from `frontend/`.

### Provisioning

The backend provides CLI scripts for initial setup and operator workflows:

```bash
cd backend
npm run provision
npm run provision:admin
npm run manage:business
```

These scripts require the backend environment variables and Supabase permissions. Use them only in an appropriately authorized environment; review their prompts before confirming changes.

## API reference

The API base URL is `http://localhost:5000/api` in local development. Except for health and login/password-reset routes, endpoints require the appropriate Supabase access token in the `Authorization: Bearer <token>` header. All listed paths are relative to the base URL except `/health`, which is served at the API root.

### Health

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public; root path, not under `/api` | API health and timestamp |

### Business authentication

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Public | Sign in a business user |
| `POST` | `/auth/reset-password` | Public | Request a password reset |
| `POST` | `/auth/update-password` | Public; requires the access and refresh tokens from a recovery link | Set a new password |
| `POST` | `/auth/logout` | Business user | Sign out |
| `GET` | `/auth/me` | Business user | Get the current user's profile |
| `POST` | `/auth/change-password` | Business user; requires current password | Change the signed-in user's password |

### Orders

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/orders/clients` | Authenticated business user | List client accounts represented in orders |
| `GET` | `/orders/summary` | Authenticated business user | Get order summary data |
| `GET` | `/orders` | Authenticated business user | List/filter paginated orders |
| `GET` | `/orders/:id` | Authenticated business user | Get one order |
| `GET` | `/orders/:id/audit` | `admin` | Get an order's audit trail |
| `POST` | `/orders` | `admin`, `clerk` | Create an order |
| `PATCH` | `/orders/:id` | `admin`, `clerk` | Update an editable order |
| `PATCH` | `/orders/:id/cancel` | `admin`, `clerk` | Cancel an order |

### Users

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/users` | `admin` | List business users |
| `GET` | `/users/:id` | Authenticated business user | Get a user profile |
| `POST` | `/users` | `admin` | Create a business user |
| `PATCH` | `/users/:id` | Authenticated business user | Update permitted profile fields |
| `PATCH` | `/users/:id/deactivate` | `admin` | Deactivate a user |
| `PATCH` | `/users/:id/reactivate` | `admin` | Reactivate a user |

### Reports and notifications

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/reports/summary` | `admin` | Get report summary |
| `GET` | `/reports/export/excel` | `admin` | Download an Excel report |
| `GET` | `/reports/export/pdf` | `admin` | Download a PDF report |
| `GET` | `/notifications` | `admin`, `clerk` | Get order-derived notifications and reminders |
| `POST` | `/notifications/reminders` | `admin`, `clerk` | Create a reminder |
| `PATCH` | `/notifications/reminders/:id` | `admin`, `clerk` | Update a reminder |
| `PATCH` | `/notifications/reminders/:id/toggle` | `admin`, `clerk` | Toggle reminder completion |
| `DELETE` | `/notifications/reminders/:id` | `admin`, `clerk` | Delete a reminder |
| `POST` | `/notifications/dismiss` | `admin`, `clerk` | Dismiss an order-derived notification |

### Platform administration

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/platform/auth/login` | Public | Sign in a platform administrator |
| `GET` | `/platform/businesses` | Platform administrator | List businesses |
| `GET` | `/platform/businesses/:id` | Platform administrator | Get a business |
| `PATCH` | `/platform/businesses/:id/suspend` | Platform administrator | Suspend a business |
| `PATCH` | `/platform/businesses/:id/reactivate` | Platform administrator | Reactivate a business |

API responses use `{ "success": true, "data": ... }` on success and `{ "success": false, "error": ... }` on errors.

## Tests and quality checks

Backend commands (run from `backend/`):

```bash
npm test
npm run test:watch
npm run test:coverage
npm run build
npm run lint
```

The backend test suite includes Supabase-backed integration tests. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` for tests that seed or access Supabase. The Vitest configuration runs test files sequentially because they share a Supabase instance.

Frontend commands (run from `frontend/`):

```bash
npm run build
npm run lint
```

The frontend build runs a TypeScript check before Parcel creates the production bundle.

## Production deployment

1. Configure the backend's Supabase credentials, `CLIENT_URL`, `PORT`, and `NODE_ENV=production` in the deployment environment.
2. Build the frontend with `npm install` and `npm run build` from `frontend/`.
3. Deploy `frontend/dist/` to a static host and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_URL` at build time.
4. Configure the static host to serve `index.html` for client-side routes. Configure the API host or reverse proxy so the frontend's API URL reaches the backend.
5. Ensure production `CLIENT_URL` matches the browser origin exactly. Do not expose the service-role key to frontend builds or static hosting.

When `VITE_API_URL` is not set for a deployed frontend, the client defaults to `/api`, which requires the API to share the frontend origin or be routed there by the hosting layer.

## Security notes

- Business identity and tenant scope are derived from verified authentication context; do not accept a client-provided `business_id` as authorization.
- Backend role checks are required even when the frontend hides or blocks a page.
- Database row-level security provides defense in depth; the backend also enforces tenant scoping.
- Business suspension is checked for authenticated business requests; suspension retains data for later reactivation.
- Order audit records are immutable by database trigger.
- Helmet, restricted CORS, and Zod request validation are enabled.
- Authentication routes have rate limiting. Platform login and report exports also have dedicated limits.
- Keep Supabase service-role credentials private and rotate them if they are exposed.

## License

No license has been specified for this repository.
