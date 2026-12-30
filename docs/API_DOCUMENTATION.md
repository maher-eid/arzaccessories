# Arz Accessories 2.0 — REST API Documentation

**Base URL (local):** `http://localhost:5000/api`  
**Format:** JSON (`Content-Type: application/json`; file uploads use `multipart/form-data`)  
**Languages:** Pass `?lang=en` or `?lang=ar`, or the `Accept-Language: ar` header. Default is `en`.

---

## Standardized Response Envelopes

### Success (Single Resource / Action)
```json
{
  "success": true,
  "message": "Optional human-readable message",
  "data": {}
}
```

### Success (Paginated List)
```json
{
  "success": true,
  "data": [],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 24,
      "total": 42,
      "totalPages": 2,
      "hasNext": true,
      "hasPrev": false
    }
  }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "price", "message": "Expected number, received string" }],
    "requestId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

---

## Authentication & Authorization

Admin endpoints require a valid admin session supplied via either:
- `Authorization: Bearer <accessToken>` header, OR
- `HttpOnly` cookie `arz_admin_access` (automatically set by `POST /api/admin/auth/login`).

**RBAC Roles & Permissions:**
- `super_admin` — Full access to all admin operations.
- `administrator` — `dashboard.view`, `products.view`, `products.manage`, `inventory.view`, `inventory.manage`, `orders.view`, `orders.manage`, `customers.view`, `customers.manage`.
- `inventory_manager` — `dashboard.view`, `products.view`, `products.manage`, `inventory.view`, `inventory.manage`.
- `order_manager` — `dashboard.view`, `orders.view`, `orders.manage`, `customers.view`.

Unauthorized requests return `401 ADMIN_AUTH_REQUIRED`. Missing permissions return `403 INSUFFICIENT_PERMISSIONS`.
Phase 4 adds granular permissions including `analytics.view`, `promotions.manage`, and the existing product, order, customer, inventory, settings, and administrator permissions. Account/role administration requires an active `super_admin`, in addition to the session guard.

---

## System & Health

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api` | Public | API name, version, phase, and root endpoint index |
| `GET` | `/api/health` | Public | Runtime and database connectivity status (non-sensitive) |
| `GET` | `/api/health/ready` | Public | Readiness check (`200` if DB connected, `503` otherwise) |

---

## Public Storefront Endpoints

### Settings
- **`GET /api/settings/public`** — Public store configuration (never exposes private keys like `low_stock_alert_threshold`).
  - Includes `store_name`, `default_language`, `currency`, `country`, `whatsapp_number`, `stock_badge_threshold` (`3`), `stock_badge_rule` (`greater_than_threshold`), `checkout_guest_enabled`, `payment_cod_enabled`, `payment_whish_manual_enabled`, `default_delivery_fee`, `free_shipping_threshold`, branding fields, and the `announcement_messages` array.
  - Announcement objects contain `{ id, text, enabled, sortOrder }`. The storefront displays only enabled entries in order; an empty/disabled list renders no ticker.
  - Logo paths reference validated, persistently stored files under `/uploads/branding/`. The public logo dimensions are maximums in pixels (width 40–360, height 20–96).

### Storefront banners
- **`GET /api/banners`** — Active banners whose optional start/end times are currently valid, ordered by `sort_order`. Reads the existing `banners` table; no new schema or banner records are created by this endpoint.

### Shipping
- **`GET /api/shipping/options`** — Active delivery areas and the default delivery fee.
- **`POST /api/shipping/quote`** — Body `{ shippingCity, shippingArea?, subtotal? }`; returns the server-calculated fee. Unknown areas use the default fee, while disabled matching areas reject the quote.
- Order creation recalculates shipping on the server and stores the final fee in `orders.shipping_fee` as an order-time snapshot.

### Product Catalog
All public product responses **never** expose `costPrice`, `rawStockQuantity`, or `deletedAt`.

Stock display rule preserved as configurable setting (`stock_badge_rule = "greater_than_threshold"`, `stock_badge_threshold = 3`):
- `quantity === 0` → `status: "out_of_stock"`, `badge: "out_of_stock"`
- `quantity > 3` → `status: "in_stock"`, `badge: "low_quantity"`
- `1 <= quantity <= 3` → `status: "in_stock"`, `badge: "none"`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/products` | Paginated catalog with filtering & sorting |
| `GET` | `/api/products/featured` | Featured active products (`featured=true`) |
| `GET` | `/api/products/new-arrivals` | New arrivals sorted by newest |
| `GET` | `/api/products/best-sellers` | Manual bestsellers or products with non-cancelled orders |
| `GET` | `/api/products/search` | Keyword search across EN/AR name, descriptions, SKU, variant SKU, slug |
| `GET` | `/api/products/:slug` | Single active product with gallery, `mainImage`, optional `secondaryImage`, active variants (including per-variant `imagePath` and `images`), attributes (including color `swatchValue` HEX), and iPhone compatibility. |

Product image objects include `isMain` and `isSecondary`. Product details display the static pickup information banner; it is not backed by a product field or store setting.

**Supported Query Parameters (list/search endpoints):**
- `page` (int ≥ 1, default `1`), `limit` (int `1..100`, default `24`)
- `lang` (`en` \| `ar`)
- `q` or `search` (string, max 200)
- `category` (category ID or slug; includes subcategories)
- `subcategory` (subcategory ID or slug)
- `iphoneModel` (model ID or slug; optional filter)
- `productType` (e.g. `physical`, `case`, `sunglasses`, `charger`, `wallet`, `watch`)
- `minPrice`, `maxPrice` (number ≥ 0)
- `availability` (`all` \| `in_stock` \| `out_of_stock`) or `inStock` (`true` \| `false`)
- `featured`, `newArrival`, `bestSeller` (`true` \| `false` \| `1` \| `0`)
- `sort` (`newest` \| `price_asc` \| `price_desc` \| `bestselling`)

### Categories
- **`GET /api/categories`** — Active categories (both flat `categories` list and hierarchical `tree`).
- **`GET /api/categories/:slug`** — Active category with child subcategories and product counts.

### Collections
- **`GET /api/collections`** — Active collections with product counts.
- **`GET /api/collections/:slug`** — Collection metadata and paginated products (supports both manual and automatic rule-based collections). Query: `page`, `limit`, `lang`.

### iPhone Models
- **`GET /api/iphone-models`** — Active database-managed iPhone models ordered by generation and `sortOrder`. Initial seed covers X, XS, XS Max, 11–11 Pro Max, 12–12 Pro Max, 13–13 Pro Max, 14–14 Pro Max, 15–15 Pro Max, 16–16 Pro Max, 17–17 Pro Max, 18 Pro, 18 Pro Max (intentionally excludes regular iPhone 18).

### Orders (Guest Checkout)
- **`POST /api/orders`** — Rate-limited (`30 / 15min` per IP). Creates a guest order in a single DB transaction.
  - Supports `Idempotency-Key` header (or `idempotencyKey` body field). Duplicate requests with the same key & payload replay with `200 OK` and `idempotentReplay: true` without double-deducting stock. Conflicting payloads return `409 IDEMPOTENCY_CONFLICT`.
  - **Server-side authority:** Prices, discounts, shipping fees, and totals are strictly computed from database records. Any price/total submitted by the client is ignored. For variant items, the server also resolves the variant-specific `imagePath` (falling back to the product's primary image) and authoritatively populates `selectedOptions.color` (`name`, `nameEn`, `nameAr`, `valueCode`, `hex`) and `selectedOptions.attributes` from the database, overwriting any client-supplied values for those keys.
  - **Stock policy (`deduct_on_order`):** Stock is locked with `FOR UPDATE` in ascending ID order and deducted immediately upon successful order placement (including Cash on Delivery). Overselling returns `409 INSUFFICIENT_STOCK`.
  - **Variant requirement:** A valid active `variantId` is required whenever the product is marked as having variants or has any active variant records. Variant ownership, activity, and variant-level stock are checked server-side; variant IDs are not trusted from browser cart state.
  - **Active payment method:** `cod` (alias `cash`). `whish_manual` (alias `whish`) is disabled by default until enabled via admin settings (`payment_whish_manual_enabled`).

**Example Request:**
```json
{
  "customerName": "Layla Hassan",
  "customerPhone": "+96170111222",
  "shippingCountry": "Lebanon",
  "shippingCity": "Beirut",
  "shippingArea": "Achrafieh",
  "shippingAddress": "Sassine Square Building 4",
  "customerNote": "Call before arrival",
  "paymentMethod": "cod",
  "items": [
    { "productId": 1, "quantity": 2 },
    { "productId": 2, "variantId": 5, "iphoneModelId": 25, "quantity": 1 }
  ]
}
```

**Example Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Order placed successfully",
  "data": {
    "idempotentReplay": false,
    "order": {
      "id": 12,
      "orderNumber": "ARZ-20261226-A1B2C3",
      "trackingToken": "3f9a...e12c",
      "subtotal": 113,
      "discountTotal": 0,
      "shippingFee": 0,
      "total": 113,
      "currency": "USD",
      "paymentMethod": "cod",
      "paymentMethodLabel": "Cash on Delivery",
      "paymentStatus": "pending",
      "orderStatus": "pending",
      "items": [],
      "statusHistory": []
    }
  }
}
```

- **`GET /api/orders/track?orderNumber=ARZ-...&phone=...`** (or `&token=...`)
  - Returns limited non-sensitive tracking status, totals, city/area, items, and status timeline. Never exposes full street address, customer phone, internal notes, or cost prices.

---

## Admin Endpoints

### Admin Authentication (`/api/admin/auth`)
| Method | Endpoint | Auth | Rate Limit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/auth/login` | Public | 20 / 15m | Body `{ email, password }`. Sets HttpOnly cookies and returns `accessToken`, `refreshToken`, `admin`. |
| `POST` | `/api/admin/auth/refresh` | Refresh token/cookie | 20 / 15m | Rotates DB session token and returns new tokens. |
| `POST` | `/api/admin/auth/logout` | Optional | API limit | Revokes DB session and clears cookies. |
| `GET` | `/api/admin/auth/me` | Required | API limit | Returns current authenticated admin profile, roles, and permissions. |

### Admin Products (`/api/admin/products`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `products.view` | Paginated list including drafts and archived records when requested. `costPrice` is included only with `analytics.view`. |
| `POST` | `/` | `products.manage` | Create product (simple or with variants, EN/AR translations, optional iPhone models, initial stock movement). For color attributes (`attributeCode: "color"` or `displayType: "color"`), `swatchValue` must be a valid `#RGB` or `#RRGGBB` HEX string (normalized to uppercase `#RRGGBB`); invalid values return `422 VALIDATION_ERROR`. Reusing a color name with a different HEX automatically derives a hex-suffixed `value_code` so existing products are never overwritten. |
| `GET` | `/:id` | `products.view` | Full admin product detail including inactive variants; `costPrice` is included only with `analytics.view`. |
| `PUT` | `/:id` | `products.manage` | Update product, translations, variants (omitted variants deactivated to preserve history), iPhone compatibility, collections |
| `PATCH` | `/:id/status` | `products.manage` | Update status: `active` \| `draft` \| `archived` |
| `DELETE` | `/:id` | `products.manage` | Archives product safely if referenced by orders or inventory movements; hard-deletes otherwise |

**Product Image Management (`/api/admin/products/:id/images`):**
- `POST /api/admin/products/:id/images` (`products.manage`) — `multipart/form-data` fields: `images` (up to 10) or `image` (1), optional `variantId`, `altText`, `isMain`. Validates extension, MIME type, AND binary magic bytes (JPEG, PNG, WebP, GIF only; max `MAX_UPLOAD_SIZE_MB` MB). Saves under UUID filename in `uploads/products/`.
- `PATCH /api/admin/products/:id/images/reorder` (`products.manage`) — Body `{ imageIds: number[] }`.
- `PATCH /api/admin/products/:id/images/:imageId/main` (`products.manage`) — Marks image as primary/main.
- `PATCH /api/admin/products/:id/images/secondary` (`products.manage`) — Body `{ imageId: number | null }`; selects an existing image as the secondary hover image, or clears it with `null`. Primary and secondary must be different images.
- `DELETE /api/admin/products/:id/images/:imageId` (`products.manage`) — Removes DB link (promotes next image if primary) and unlinks file safely.

### Admin Categories (`/api/admin/categories`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `products.view` | All categories (active & inactive) + tree |
| `POST` | `/` | `products.manage` | Create category/subcategory with EN/AR translations |
| `PUT` | `/:id` | `products.manage` | Update category (prevents self-parenting & circular hierarchy) |
| `PATCH` | `/:id/status` | `products.manage` | Toggle `isActive` |
| `DELETE` | `/:id` | `products.manage` | Deactivates if referenced by products/subcategories; deletes otherwise |
| `POST` | `/:id/image` | `products.manage` | `multipart/form-data` field `image` (or `images`, 1 file). Validates extension, MIME type, binary magic bytes (JPEG, PNG, WebP, GIF), and `MAX_UPLOAD_SIZE_MB`. Saves under UUID filename in `uploads/categories/`, updates `categories.image_path`, unlinks any previous uploaded category file, and returns the updated category. |
| `DELETE` | `/:id/image` | `products.manage` | Clears `categories.image_path`, safely unlinks the uploaded category file if stored under `/uploads/categories/`, and preserves the category record. |

### Admin Collections (`/api/admin/collections`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `products.view` | All collections; admin responses include `productIds` for safe manual membership editing |
| `POST` | `/` | `products.manage` | Create manual or automatic collection |
| `PUT` | `/:id` | `products.manage` | Update collection |
| `PUT` | `/:id/products` | `products.manage` | Replace ordered manual collection products `{ productIds: number[] }` |
| `DELETE` | `/:id` | `products.manage` | Delete collection |

### Admin iPhone Models (`/api/admin/iphone-models`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `products.view` | All models with linked product counts |
| `POST` | `/` | `products.manage` | Add new model `{ generation, modelName, slug?, sortOrder?, isActive? }` |
| `PATCH` | `/reorder` | `products.manage` | Reorder via `{ items: [{ id, sortOrder, generation? }] }` or `{ orderedIds: number[] }` |
| `PUT` | `/:id` | `products.manage` | Edit model |
| `PATCH` | `/:id/status` | `products.manage` | Activate/deactivate model |
| `DELETE` | `/:id` | `products.manage` | Deactivates if linked to products/variants; deletes otherwise |

### Admin Product Attributes (`/api/admin/attributes`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `products.view` | List reusable attributes (`color`, `size`, `material`, `model`, custom) and their values |
| `POST` | `/` | `products.manage` | Create attribute with EN/AR labels |
| `POST` | `/:id/values` | `products.manage` | Add value option (with optional `swatchValue`) |

### Admin Inventory (`/api/admin/inventory`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `inventory.view` | Unified paginated view across simple products and variants (`search`, `q`, `categoryId`, `stockStatus`) |
| `GET` | `/movements` | `inventory.view` | Immutable stock movement ledger (`productId`, `variantId`, `movementType`) |
| `GET` | `/low-stock` | `inventory.view` | Items where `0 < stock_quantity <= threshold` (supports optional `?threshold=N`) |
| `GET` | `/out-of-stock` | `inventory.view` | Tracked items where `stock_quantity <= 0` |
| `POST` | `/adjust` | `inventory.manage` | Transactional stock adjustment with row locking, negative-stock guard, audit log, and `Idempotency-Key` support |
| `GET` | `/:productId` | `inventory.view` | Product + variant stock details and latest 50 movements |

**Example Adjustment Request (`POST /api/admin/inventory/adjust`):**
```json
{
  "productId": 1,
  "variantId": null,
  "quantityChange": 15,
  "movementType": "purchase",
  "reason": "New shipment received"
}
```
Provide **either** `quantityChange` (non-zero integer delta) **or** `setQuantity` (integer ≥ 0), not both.

### Admin Orders (`/api/admin/orders`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `orders.view` | Paginated orders filtered by `status`, `paymentStatus`, `paymentMethod`, `search`/`q` |
| `GET` | `/:id` | `orders.view` | Order details and history. Cost fields require `analytics.view`; customer PII and customization notes require `customers.view`; tracking tokens are never returned. |
| `PATCH` | `/:id/status` | `orders.manage` | Update status (`pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`) and optional `paymentStatus`/`note`. Cancelling restores stock **once** if `stockDeducted && !stockRestored`. |
| `PATCH` | `/:id/notes` | `orders.manage` | Update internal `adminNote` |
| `GET` | `/:id/invoice` | `orders.view` | Structured printable invoice JSON (excludes `costPrice` and internal `adminNote`) |

### Admin Store Settings (`/api/admin/settings`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `settings.manage` | Full list of public and private store settings |
| `PUT` | `/` | `settings.manage` | Bulk update settings `{ settings: { key: value } }`; also accepts up to 30 announcement objects and validates logo dimensions |
| `POST` | `/branding/logos/:variant` | `settings.manage` | Upload and persist a `multipart/form-data` `image` file for `desktop` or `mobile`; checks MIME, extension, binary signature, and configured size limit before replacing the old logo |
| `DELETE` | `/branding/logos/:variant` | `settings.manage` | Remove the selected desktop or mobile logo and its stored file |
| `GET` | `/banners` | `settings.manage` | List all homepage banners, including inactive and scheduled entries |
| `POST` | `/banners` | `settings.manage` | Create a banner with multipart `image` and optional title, subtitle, button text/URL, and active state (maximum four) |
| `PUT` | `/banners/:id` | `settings.manage` | Update banner fields and optionally replace its validated image |
| `PATCH` | `/banners/reorder` | `settings.manage` | Set complete display order with `{ orderedIds: number[] }` |
| `DELETE` | `/banners/:id` | `settings.manage` | Delete a banner and its uploaded image |
| `GET` | `/shipping` | `settings.manage` | Read default delivery fee and configured areas |
| `PUT` | `/shipping` | `settings.manage` | Update default fee with `{ defaultFee }` |
| `POST` | `/shipping/areas` | `settings.manage` | Add an area with `{ areaName, cityName?, shippingFee?, isActive? }` |
| `PUT` | `/shipping/areas/:id` | `settings.manage` | Update a delivery area's name, city, fee, or active status |
| `DELETE` | `/shipping/areas/:id` | `settings.manage` | Remove a delivery area; existing order fee snapshots remain unchanged |

Branding and announcement preferences use the existing `store_settings` key/value table. Migration `005_storefront_branding_announcements.sql` inserts defaults without changing table structure. The announcement defaults are editable in Admin Dashboard → Store Settings → Branding; the initial support message makes no 24/7 service claim.

Shipping areas and the configurable default use additive migration `006_phase5_7_shipping_and_order_notifications.sql`. It creates `shipping_settings`, `delivery_areas`, and `order_notification_outbox`; it does not alter or rewrite existing order, inventory, product, or account rows. Initial nearby area fees are intentionally unset and therefore fall back to the default until configured by an administrator.

After an order transaction commits, an outbox message is queued for `accessoriesarz@gmail.com`; delivery failures are retried with backoff. Configure these backend-only environment variables: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false` (STARTTLS is required), `SMTP_USER` (Gmail account), `SMTP_PASSWORD` (Google App Password), and `SMTP_FROM` (for example `Arz Accessories <your-gmail-address@gmail.com>`). Never place SMTP credentials in frontend variables or source control. The `npm --prefix backend run email:check` command verifies SMTP connectivity/authentication without sending a message. Missing configuration leaves notifications queued and logs setup instructions. Tests use an injected fake transport and do not send real mail. The backend also attempts to process queued notifications on startup and after order placement.

Migration `007_product_images_and_pickup.sql` is retained unchanged for checksum compatibility with databases that have already recorded it. Current product APIs do not read or write its legacy pickup fields. Pickup details are static product-page copy and require no database field, settings dependency, or new API. Migration `008_reconcile_product_images_secondary_role.sql` is an idempotent schema-drift guard for the secondary image column.

### Admin Dashboard & Analytics
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard/summary` | `dashboard.view` | Database-backed order, revenue, inventory, and product summary. Revenue is withheld without `analytics.view`. |
| `GET` | `/api/admin/analytics/sales?from=YYYY-MM-DD&to=YYYY-MM-DD&groupBy=day%7Cmonth` | `analytics.view` | Period totals and time series for revenue, cost of goods, gross profit, and units without recorded cost. Profit is `null` when the required cost data is incomplete. |

### Admin Customers (`/api/admin/customers`)
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `customers.view` | Paginated registered customers and guest customers derived from orders |
| `GET` | `/:id` | `customers.view` | Registered customer profile, saved addresses, and order history |
| `PATCH` | `/:id/status` | `customers.manage` | Enable or disable a registered customer account |

### Admin Coupons (`/api/admin/coupons`)
All operations require `promotions.manage`.
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | List coupons and redemption counts |
| `POST` | `/` | Create a coupon with validated discount, date, and usage limits |
| `PUT` | `/:id` | Update a coupon |
| `DELETE` | `/:id` | Delete unused coupon or safely deactivate a redeemed coupon |

### Admin Access Management (`/api/admin/access`)
All endpoints require an authenticated active `super_admin`.
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/users?page=1&limit=100` | List administrator accounts and assigned roles |
| `POST` | `/users` | Create an administrator with a supplied password and role assignments |
| `PATCH` | `/users/:id` | Update profile, password, roles, or active status |
| `GET` | `/roles` | List roles and available permissions |
| `POST` | `/roles` | Create a role with permission assignments |
| `PUT` | `/roles/:id/permissions` | Replace a role's permission assignments |

The last active super-admin cannot be disabled. Role permission updates are recorded in the administrator audit trail.

---

## Common Error Codes

| HTTP Status | Code | Meaning |
| :--- | :--- | :--- |
| `400` | `BAD_REQUEST` / `PRODUCT_UNAVAILABLE` / `INVALID_CATEGORY` / `PAYMENT_METHOD_DISABLED` | Invalid reference or disabled business action |
| `401` | `ADMIN_AUTH_REQUIRED` / `INVALID_CREDENTIALS` / `SESSION_EXPIRED` | Missing or invalid authentication |
| `403` | `INSUFFICIENT_PERMISSIONS` / `ACCOUNT_DISABLED` / `CORS_FORBIDDEN` | Authenticated but not permitted |
| `404` | `ROUTE_NOT_FOUND` / `PRODUCT_NOT_FOUND` / `ORDER_NOT_FOUND` | Resource missing or not public |
| `409` | `DUPLICATE_ENTRY` / `INSUFFICIENT_STOCK` / `NEGATIVE_STOCK_PREVENTED` / `IDEMPOTENCY_CONFLICT` / `ORDER_ALREADY_CANCELLED` | State or uniqueness conflict |
| `422` | `VALIDATION_ERROR` | Request schema or file-signature validation failed |
| `429` | `RATE_LIMITED` / `AUTH_RATE_LIMITED` / `ORDER_RATE_LIMITED` | Too many requests |
| `503` | `DB_UNAVAILABLE` | Database connection unavailable |
