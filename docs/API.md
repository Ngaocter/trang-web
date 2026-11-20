# API reference

Base URL in development: `http://localhost:4000/api`. Protected routes require `Authorization: Bearer <token>`. Access tokens are signed using HS256 and expire after eight hours; the API rechecks account activation and token version against SQL Server, so deactivation or password reset revokes existing sessions. Error responses use `{ "error": "..." }`; validation errors may include `details`.

## Authentication

### `POST /auth/login`

Request: `{ "email": "admin@example.com", "password": "..." }`

Returns `{ "token": "...", "user": { "id": "...", "role": "Admin", "warehouseId": null } }`. Invalid credentials return `401`.

- `GET /auth/me` — verifies the bearer token and confirms the account is active; returns the account ID, email, display name, role, and assigned warehouse.
- `PATCH /auth/password` — authenticated password change. Request: `{ "currentPassword": "...", "newPassword": "..." }`. New passwords must be at least 12 characters with uppercase, lowercase, a number, and a symbol. Incorrect current password or invalid input returns `400`; success returns a replacement access token.
- `POST /auth/password-reset` — accepts `{ "email": "user@example.com" }` and always returns a generic `202` response for valid input to avoid disclosing whether an account exists. Rate-limited to 5 requests per IP per 15 minutes. Requires SMTP configuration.
- `POST /auth/password-reset/confirm` — accepts `{ "token": "<64 hex characters>", "newPassword": "..." }`. The single-use token expires after 30 minutes. Successful reset invalidates existing access tokens and other reset links for that account.

## Health and dashboard

- `GET /health` — verifies both API and SQL Server connectivity; returns `503` if the database is unavailable.
- `GET /dashboard/summary` — available to authenticated roles. Inventory value is returned only to Admin, WarehouseManager, and Accountant; other roles receive operational counts without financial totals. Warehouse-assigned users receive counts scoped to their warehouse where applicable.

## Products and documents

### `GET /warehouses`

Returns active warehouses. Assigned warehouse users only see their own warehouse.

### `GET /users` and `POST /users`

Admin can list all accounts and create any role. WarehouseManager can list and create only `WarehouseStaff` accounts assigned to the manager's own warehouse. Listing never returns password hashes. Account creation requires a unique email, display name, role, and a password of at least 12 characters containing uppercase, lowercase, a number, and a symbol. Warehouse staff/managers must be assigned an active warehouse; other roles cannot be assigned to one. The new user's password is stored as a bcrypt hash, and account creation is recorded in the activity log. Duplicate email returns `409`. Roles that Admin can create: `Admin`, `WarehouseManager`, `WarehouseStaff`, `Accountant`, `Viewer`.

### `PATCH /users/:id`

Admin can activate/deactivate any account; WarehouseManager can do so only for `WarehouseStaff` in the manager's own warehouse. Accepts `{ "isActive": true|false }`. Administrators cannot deactivate their own account or the final active administrator. Changes are recorded in the activity log. Account removal is a reversible deactivation rather than a hard delete, preserving audit and document history.

### `GET /products`

Query parameters: `search` (optional), `warehouseId` (optional SQL Server `uniqueidentifier`), `page` (default 1), `pageSize` (default 20, maximum 100). Returns `{ "data": [...], "page": 1, "pageSize": 20 }`. Users with an assigned warehouse cannot request another warehouse. `UnitCost` is omitted for WarehouseStaff and Viewer.

### `GET /documents`

Requires Admin, WarehouseManager, WarehouseStaff, or Accountant. Returns the latest 100 documents, scoped to the user's assigned warehouse when present. WarehouseStaff only sees inbound and outbound history; Viewer is denied.

### `POST /documents`

Allowed roles: `Admin`, `WarehouseManager`, `WarehouseStaff`. WarehouseStaff may create inbound, outbound, and stocktake documents, but not transfers. Every document requires a non-empty `reason` and 1–500 distinct product lines.

```json
{
  "type": "Outbound",
  "sourceWarehouseId": "93ee58b3-baf3-41af-a7db-d8bc75f83d2d",
  "reason": "Xuất hàng theo đơn bán",
  "lines": [
    { "productId": "ac21061e-824a-438c-99b7-b77dc2439d55", "quantity": 3 }
  ]
}
```

Types are `Inbound`, `Outbound`, `Transfer`, `Stocktake`. Inbound requires a destination warehouse; outbound requires a source; transfers require two different warehouses; stocktake uses each line's `quantity` as the **counted on-hand quantity**, not a delta. New documents are `PendingApproval`; creating one does not change inventory.

### `PATCH /documents/:id/approve`

Allowed roles: `Admin`, `WarehouseManager`.

```json
{ "decision": "approve", "reason": "Đã đối chiếu chứng từ" }
```

`decision` is `approve` or `reject`; a reason is mandatory. The API checks document state and, for outbound/transfer, available stock in a serializable SQL transaction. Approving posts inventory changes and immutable stock-movement records through the SQL trigger in the same transaction. Insufficient stock or an already-processed document returns `409`. Rejected documents do not change stock.

## WMS catalog, inventory, reports, and activity

These authenticated routes are mounted under `/api/wms`:

- `GET /catalog/:resource` — role-filtered lists. Admin and WarehouseManager can view all catalog resources; WarehouseStaff and Viewer can view products and warehouses; Accountant can view products, warehouses, and suppliers. Warehouse-assigned roles only see their assigned warehouse. Product `UnitCost` is omitted for WarehouseStaff and Viewer.
- `POST /catalog/:resource` — create a catalog record. Admin can create all resources; WarehouseManager can create products and categories. WarehouseStaff, Accountant, and Viewer are read-only.
- `PATCH /catalog/:resource/:id` — update catalog fields or set `isActive` to archive/reactivate. Admin can update all resources; WarehouseManager can update products, categories, and only the warehouse assigned to that account.
- `POST /catalog/products/images` — upload a JPEG, PNG, or WebP image (maximum 5 MB); requires `Admin` or `WarehouseManager` and returns an `imageKey`.
- `DELETE /catalog/products/images/:imageKey` — delete an uploaded image only when no product references it; requires `Admin` or `WarehouseManager`.
- `GET /inventory` — current quantity by warehouse and product. Users assigned to a warehouse only see that warehouse's inventory. `UnitCost` and `StockValue` are omitted for WarehouseStaff and Viewer.
- `GET /documents/:id` — document detail and lines; warehouse-assigned users can only read documents involving their warehouse. WarehouseStaff can only read inbound/outbound details and do not receive line costs.
- `GET /reports/stock` — current stock/value report; allowed to Admin, WarehouseManager, and Accountant.
- `GET /reports/movements?days=30` — movement report for 1–365 days; allowed to Admin, WarehouseManager, and Accountant.
- `GET /activity` — latest 500 audit entries; Admin sees all, WarehouseManager sees entries by users assigned to the same warehouse.

Catalog list responses use `{ "data": [...] }`; create returns `201` and an `id`; update returns `{ "updated": true }`. Catalog writes are recorded in `ActivityLogs`. The frontend exports the visible rows to native `.xlsx` or UTF-8 CSV.

Products accept an optional `imageKey` referencing one of the bundled product images or a validated uploaded image; unknown filenames are rejected. Uploaded images are served as public product assets from `/uploads/products/` and stored under `backend/uploads/products/`. The database must have the `ImageKey` column from `database/migrations/002_product_image_key.sql` (included in the current `database/schema.sql`).

## Role names

`Admin`, `WarehouseManager`, `WarehouseStaff`, `Accountant`, `Viewer`.

- **Admin:** full access to the existing application modules and account management.
- **WarehouseManager:** manages products, categories, and the assigned warehouse; creates and approves warehouse documents; views reports and activity; manages WarehouseStaff accounts only in the assigned warehouse.
- **WarehouseStaff:** views products, assigned warehouse, and inventory; creates inbound/outbound/stocktake documents and reads inbound/outbound history. Cannot manage catalogs, approve documents, or view reports/financial values.
- **Accountant:** read-only access to products, suppliers, warehouses, documents, and reports, including financial values and exports.
- **Viewer:** dashboard, product, warehouse, and quantity views. Report access is denied by default because per-report grants are not configured.

WarehouseManager/Staff sessions must have an assigned warehouse; warehouse scope is enforced by the API, not only the UI. WarehouseStaff can create documents but cannot approve them. Protected mutations are deny-by-default.

## Current gaps

The schema and frontend cover core master data, users, inventory, documents, stock movements, reports, and activity logs. Password recovery uses one-time hashed tokens and requires SMTP configuration. The current application is React/Express (not Django); Django Admin, PDF export, account role editing, and per-report Viewer grants are not implemented. Account removal uses deactivation instead of hard deletion to preserve audit history. Production acceptance still requires automated authenticated SQL integration/E2E tests and deployment hardening (TLS, least-privilege SQL identity, backups, monitoring, and load/concurrency testing).
