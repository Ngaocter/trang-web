# KhoVận — Warehouse Management System

WMS starter built with React + TypeScript, Express + TypeScript, and Microsoft SQL Server.

> **Scope:** the application includes an authenticated React interface, SQL Server schema, role-based account management, catalog CRUD, warehouse document workflows, stock/report/activity views, native `.xlsx` and CSV export, password changes, and SMTP-based password recovery. Production acceptance still requires authenticated SQL integration/E2E tests and deployment hardening; see [the API reference](docs/API.md) and [the test report](docs/TEST-REPORT.md).

## Requirements

- Node.js 22 or later and npm
- SQL Server 2019 or later
- SQL Server authentication credentials with permission to create/use the application database, or Windows Authentication for local development

## Run locally

1. Create the database and tables by running `database/schema.sql` in SQL Server Management Studio or `sqlcmd`. For an existing database, run `database/migrations/001_password_reset_tokens.sql` and `database/migrations/002_product_image_key.sql`. To load the optional sample product catalog and estimated prices, run `database/seed_sample_products.sql` after the schema or migrations. Create a dedicated SQL login and mapped database user, run `database/permissions.sql`, and add the user to the `wms_app` database role.
2. Copy `backend\.env.example` to `backend\.env`, then set the SQL Server connection values, a random `JWT_SECRET` of at least 32 characters, and the SMTP settings if password recovery is needed.
3. Install and build:

   ```powershell
   npm install
   npm run build
   ```

4. Create the initial administrator. Set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (at least 14 characters), and `BOOTSTRAP_ADMIN_NAME` in the current PowerShell session, then run:

   ```powershell
   npm run seed:admin -w backend
   ```

5. Start the API and frontend:

   ```powershell
   npm run dev
   ```

6. Open `http://localhost:5173` and sign in with the administrator account created above. The API listens on `http://localhost:4000`.

The frontend proxies `/api` requests to the local API. For production, configure TLS, a production SQL Server account with least privilege, secret management, backups, and an explicit CORS origin.

Uploaded product images are stored under `backend/uploads/products/` and served as product assets. This directory is excluded from Git; persist and back it up with the application data when deploying.

## Project layout

- `frontend/` — responsive React dashboard, catalog, document, stock, report, activity, and employee screens
- `backend/` — Express API, JWT/RBAC middleware, SQL Server connection, administrator bootstrap, validation tests
- `database/schema.sql` — SQL Server schema, indexes, reset-token storage, document-number procedure, and inventory-posting trigger
- `database/migrations/` — additive SQL migrations for existing installations
- `database/seed_sample_products.sql` — optional sample grocery products with estimated VND costs and local image references
- `docs/` — API reference, setup/use guide, UML, and test report

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run API and Vite development server |
| `npm run build` | Type-check and build both workspaces |
| `npm test` | Run backend validation/auth-reset tests and frontend XLSX tests |
| `npm run seed:admin -w backend` | Create the first administrator from environment variables |
