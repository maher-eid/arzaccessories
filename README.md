# Arz Accessories 2.0

**Style Beyond Technology** — Full-stack e-commerce platform rebuild using React + Vite + Tailwind CSS + Express + MySQL/MariaDB.

---

## Project Structure

```text
Arz Accessories Web/
├── backend/                  # Node.js + Express REST API & existing SQL dump
│   ├── src/
│   │   ├── config/           # Environment validation & MySQL2 pool
│   │   ├── controllers/      # Route handlers
│   │   ├── middleware/       # Security, logging, validation, error handling
│   │   ├── routes/           # Versioned/organized /api routes
│   │   ├── services/         # Business logic & transactions
│   │   ├── utils/            # Logger, AppError, asyncHandler, API response helpers
│   │   ├── validators/       # Zod schemas
│   │   ├── uploads/          # Local media storage (gitignored contents)
│   │   ├── app.js            # Express app setup (testable without listening)
│   │   └── server.js         # Process entry point & graceful shutdown
│   ├── .env.example
│   ├── package.json
│   └── u536544745_arzaccessories.sql
├── frontend/                 # React + Vite storefront & admin workspace
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/          # LanguageContext, CartContext, AppContext
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/         # Centralized Fetch API client
│   │   ├── styles/           # Tailwind v4 tokens & LTR/RTL font rules
│   │   ├── translations/     # Centralized i18next EN/AR resources
│   │   └── utils/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── database/
│   ├── documentation/        # Schema audits, ERDs & migration instructions
│   ├── migrations/           # Non-destructive SQL migrations (Phases 3–4)
│   └── seeds/                # Reference data, RBAC & settings seeds
├── .gitignore
├── CHANGELOG.md
├── PHASE_3_AUDIT.md
├── IMPLEMENTATION_STATUS.md
└── README.md
```

---

## Prerequisites

- **Node.js** >= 20 (tested locally on Node `v24.22.0` / npm `11.19.1`)
- **MySQL 8+ or MariaDB 10.6+/12.x** (when running database-backed Phase 3+ features locally)
- **Git** (recommended for version control)

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
   Or individually:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

2. **Configure environment files (never commit `.env`):**
   - Copy `backend/.env.example` to `backend/.env` and set your local MySQL connection values. Do not point local migrations or tests at a production database.
   - Copy `frontend/.env.example` to `frontend/.env` (optional for local dev since Vite proxies `/api` and `/uploads` to `http://localhost:5000`).
   - Configure strong, unique JWT, cookie, and CSRF secrets before deployment; development defaults are rejected in production.

3. **Database migrations, seeds, and first Super Admin (local development database only):**
   > Before running migrations or seeds, privately verify that `backend/.env` has `NODE_ENV=development`, a loopback `DB_HOST` (`localhost`, `127.0.0.1`, or `::1`), and the intended local development `DB_NAME`. Never paste `.env` contents into chat. Do not run these commands against production. Existing deployments require read-only schema inspection and a validated staging migration first.
   ```bash
   npm --prefix backend run migrate
   npm --prefix backend run migrate:status
   npm --prefix backend run seed
   npm --prefix backend run admin:create
   ```
   > **Note:** `admin:create` is an interactive, one-time bootstrap. It asks for your full name and email, then asks twice for your password without echoing it to the terminal. The password must be at least 12 characters and contain uppercase, lowercase, and numeric characters. It stores a bcrypt hash, takes a transaction lock, and refuses to create another Super Admin. It accepts no credential command-line arguments or environment variables and only runs against a development environment with a local DB host and a non-test/non-production database name. No default credentials exist.

4. **Run development servers (in two terminals):**
   ```bash
   npm run dev:backend
   ```
   ```bash
   npm run dev:frontend
   ```
   - Backend API: `http://localhost:5000/api`
   - Health check: `http://localhost:5000/api/health`
   - Readiness check: `http://localhost:5000/api/health/ready`
   - Frontend Vite app: `http://localhost:5173`

5. **Run automated backend tests (separate test database `arz_accessories_v2_test`):**
   ```bash
   npm --prefix backend test
   ```
   Vitest sets the API and migration target to `arz_accessories_v2_test` before application modules load. The configured database account must have permission to create and use that database.

6. **Verify builds & syntax:**
   ```bash
   npm run check:backend
   npm run build:frontend
   ```

## Single-origin Node.js deployment

The Express app can serve the Vite build and the API from the same origin. Configure the hosting app root as the repository root and use Node.js 20 or newer. Set Hostinger's Build command to `npm run build` and its Start command to `npm start`:

```bash
npm run build
npm start
```

The build command installs backend production dependencies, installs the frontend build dependencies, and builds the frontend into `frontend/dist`, the path served by Express. Since `frontend/dist` is ignored by Git, this build must complete before the backend starts.

The frontend API base defaults to `/api`, and Express serves the built frontend routes as an SPA while keeping API and upload paths separate. Unsafe `/api/admin` requests require a signed CSRF cookie bound to the current admin auth cookie, a matching `X-CSRF-Token` header, and an allowed request origin.

Vite embeds frontend environment values when `npm run build:frontend` runs; `.env.example` is a template and is not loaded automatically. Production builds always use the same-origin `/api` path, regardless of a stale `VITE_API_BASE_URL` build setting. During local development, `/api` and `/uploads` use the Vite proxy, targeting `http://localhost:5000` by default; `VITE_API_PROXY_TARGET` only changes that development proxy. `VITE_SITE_URL` is currently present in the frontend env example but is not consumed by the application.

In Hostinger's Node.js application environment, set `NODE_ENV=production`, `HOST=0.0.0.0`, `COOKIE_SECURE=true`, and `CORS_ORIGINS` to the exact HTTPS storefront origin (include both apex and `www` only if both are served). Passenger manages the socket and does not provide `PORT`; the server defaults to port `3000` when it is absent and accepts a valid explicitly configured port. Also provide production database credentials and unique production secrets. Do not store production credentials in the repository or a frontend environment file.

The backend requires these manually configured production values: `NODE_ENV`, `HOST`, `COOKIE_SECURE`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `CORS_ORIGINS`, and four distinct secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, and `CSRF_SECRET`). Production settings are not loaded from `backend/.env`; configure them in Hostinger's Node.js application environment. Each secret must be at least 32 bytes and contain at least 16 distinct characters. CORS origins must be exact HTTPS origins.

When local filesystem image storage is used, configure `UPLOAD_DIR` to an absolute directory that you have confirmed exists or can be created and is writable by the application; do not assume an arbitrary persistent path exists. With all six R2 settings configured, `UPLOAD_DIR` is optional because new image uploads go to R2. The default remains `src/uploads` for local development. Existing `/uploads/...` records and files are not moved or deleted by changing this setting.

Optional Cloudflare R2 image storage is enabled by setting all six `R2_*` variables in the backend environment (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, and `R2_PUBLIC_URL`). Leave all six blank to keep local filesystem uploads. New product, category, branding, and banner uploads use R2 and save their public URLs in the existing image-path fields. Existing `/uploads/...` records and files are not migrated; keep their current upload storage available. Never commit R2 credentials.

### Optional Gmail order notifications

Order notification credentials belong only in `backend/.env`; never add them to frontend environment files or commit them. Configure:

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-gmail-address@gmail.com
SMTP_PASSWORD=your-16-character-google-app-password
SMTP_FROM="Arz Accessories <your-gmail-address@gmail.com>"
```

Port 587 uses STARTTLS. Use a Google App Password, not your Google account password. Notifications go to the fixed store inbox `accessoriesarz@gmail.com`. `npm --prefix backend run email:check` checks SMTP connectivity and authentication without sending an email. If SMTP is missing, queued messages remain pending and the backend logs which variable names to configure. Automated tests inject a fake transport; they never send customer notifications.

---

## Documentation Index

- [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) — Phase 3–4 REST API reference (public & admin endpoints, payloads, errors, RBAC)
- [Admin workspace](http://localhost:5173/admin) — Protected dashboard for catalog, inventory, orders, customers, analytics, promotions, settings, and access management
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) — Current implementation and verification status
- [PHASE_3_AUDIT.md](PHASE_3_AUDIT.md) — Inspected feature evidence, test results, and remaining database checks
- [CHANGELOG.md](CHANGELOG.md) — Change history across phases
- [database/documentation/DATABASE_AUDIT_AND_SCHEMA.md](database/documentation/DATABASE_AUDIT_AND_SCHEMA.md) — Existing database audit, target schema & pre-Phase 3 checklist

The customer storefront is integrated with the product, category, and guest-order APIs. The `/admin` workspace uses the same API client with cookie-based admin authentication; every admin API independently enforces permissions. Development tests target the separate `arz_accessories_v2_test` database. Do not run migrations against production.

### First Super Admin and dashboard login

After confirming the local backend database is migrated and seeded, open an interactive PowerShell terminal:

```powershell
Set-Location "C:\Users\PC\Desktop\WebProject\Arz Accessories Web"
npm --prefix backend run admin:create
```

Enter your own full name, email, and password at the prompts. The password is hidden while typing; do not put it in a command, `.env`, or chat. If a Super Admin already exists, the one-time bootstrap intentionally refuses to run.

Start the backend and frontend in separate terminals from the project root:

```powershell
npm run dev:backend
```

```powershell
npm run dev:frontend
```

Then open `http://localhost:5173/admin` and sign in with the email and password you entered in the local terminal.
