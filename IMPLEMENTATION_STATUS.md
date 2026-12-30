# Implementation Status

**Updated:** 2026-12-29  
**Phase:** 5.10 — Static pickup information and product schema decoupling  
**Outcome:** Product pickup copy is static storefront information; backend product operations no longer depend on a pickup database field. Migration 007 remains unchanged for checksum compatibility. No schema changes or deployment were made.

## Phase 5.9 checklist

| Area | Status | Notes |
|---|---|---|
| SMTP environment and test behavior | **Implemented** | Backend variables are `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. Gmail uses port 587 with required STARTTLS. `npm --prefix backend run email:check` verifies connectivity/authentication without sending; absent config keeps outbox rows pending and logs variable-name guidance. Integration tests inject a fake transport and never send real email. |
| iPhone model controls | **Implemented** | Product detail renders only that product's active database-linked models as rounded buttons, selects the first model by default, and lets the customer change it. Color swatches and mandatory variant selection remain separate. |
| Pickup information | **Implemented** | Product detail pages always show translated static pickup information near stock and delivery controls. It does not depend on product data, store settings, or a new API. |
| Secondary product images | **Implemented** | New `is_secondary` image role persists on the existing `product_images` record. Admin product editor and Image Library can choose, replace, and remove a secondary image; API rejects primary/secondary collisions. Shared product cards crossfade on fine-pointer hover only. |
| Migration scope | **Unchanged** | No migration or database operation was added for the static pickup message. Migration 007 is retained unchanged for checksum compatibility; its legacy pickup fields are unused by current application code. |
| Verification and screenshots | **Verified** | Backend: 7 test files / 63 tests passed on `arz_accessories_v2_test`, including product CRUD and Admin dashboard/API coverage. Browser verification confirmed the static pickup text on the product detail page. Frontend production build passed with the existing Vite chunk-size advisory. No migration or production database changes were made. |

## Phase 5.8 checklist

| Area | Status | Notes |
|---|---|---|
| Admin branding and logo upload | **Implemented / test verified** | Added Branding controls under Store Settings for desktop/mobile logo previews, upload/replace/remove, and bounded display dimensions. Reuses magic-byte, MIME/extension, UUID storage, size-limit, audit-log, and persistent `/uploads/branding/` infrastructure. New files are written and committed before the previous logo file is removed. Header and footer use saved public logo paths with a monogram fallback. |
| Editable announcement ticker | **Implemented / test verified** | Added persisted message add/edit/delete/enable/reorder controls (up to 30 entries) and one continuous duplicated-track ticker. Hover pauses and resumes; animation is slow, handles RTL, and turns off under `prefers-reduced-motion`. Initial support copy does not claim 24/7 service; the existing WhatsApp bubble's 24/24 phrase was also replaced. |
| Product imagery and spacing | **Implemented / build verified** | Shared product cards, catalog/home/related grids, cart thumbnails, and detail galleries use larger, consistent image areas with `object-contain` to preserve full products. Added responsive section/grid spacing tokens and reduced excess spacing. Fixed the home category grid's mobile min-height/aspect-ratio overflow; verified no horizontal overflow at 390px. |
| White theme and brand color | **Implemented / build verified** | Storefront canvas is `#FFFFFF`, muted surfaces/borders are neutral grey, and the primary remains `#000919`. Removed cream-toned default storefront surfaces/accents. |
| Mandatory color variant selection | **Implemented / test and browser verified** | Product detail does not preselect a color, keeps Add to Cart disabled until a valid active variant is chosen, shows a clear prompt, updates image/price/stock from the selected variant, and stores the exact variant ID. Backend order validation requires a variant when the product is flagged or has active variant records, then checks ownership/activity/stock and derives authoritative order details. Products without variants remain addable. |
| Backend integration tests | **Passed** | `npm --prefix backend test` — **7 files, 59 tests passed**. Includes branding upload/replace/reject/remove/persistence, announcements/settings bounds, missing/out-of-stock/inconsistent-flag variants, and simple products. Vitest config and integration fixtures constrain DB work to `arz_accessories_v2_test`. |
| Backend check and frontend production build | **Passed** | `npm run check:backend` plus syntax checks for changed backend modules passed. `npm --prefix frontend run build` passed; existing Vite chunk-size advisory (>500 kB) remains non-failing. |
| Browser checks and screenshots | **Passed** | Captured desktop and mobile storefront screenshots. Verified ticker hover pause/resume, reduced-motion disablement, RTL animation direction, no mobile overflow, disabled Add to Cart before color selection, selected color/variant ID in browser cart, and unchanged add-to-cart behavior for a product without variants. |
| Deployment/data scope | **Not performed** | No production database access/migration, deployment, or Phase 6 work. The new additive settings migration must be applied to a target environment before using the branding controls there. |

## Phase 5.7 — Homepage banners, shipping & order notifications

| Area | Status | Notes |
|---|---|---|
| Homepage banner management | **Implemented / API test verified** | Admin can upload, replace, disable, reorder, and delete up to four validated banners. The storefront hides inactive or out-of-window entries. |
| Responsive storefront and product inquiries | **Implemented / browser checked** | Banner/hero, compact product layout, and product WhatsApp inquiry URL were checked at desktop and 390px mobile. No horizontal overflow was measured. |
| Shipping rates | **Implemented / integration verified** | Default fee and per-area fees are configurable. Unknown areas use the default; disabled matching areas reject checkout. Order totals are calculated server-side and retain a fee snapshot. The four initial nearby areas intentionally use the default until their individual fees are configured. |
| Order email notifications | **Implemented / integration verified** | Order data is persisted to an outbox in the order transaction; mocked success and failure paths verify sent status, retry state, and attempt counts. SMTP is optional and is not configured here; no real messages were sent. |
| Migration scope | **Verified / isolated test database only** | `006_phase5_7_shipping_and_order_notifications.sql` is applied with a matching checksum on `arz_accessories_v2_test`. It adds `shipping_settings`, `delivery_areas`, and `order_notification_outbox`; production was not accessed or changed. |
| Automated checks | **Passed** | All backend tests: **7 files, 62 tests passed** on `arz_accessories_v2_test`; backend syntax check and frontend production build passed. Vite retains its existing non-failing chunk-size advisory. |
| Deployment | **Not performed** | No deployment or production migration was performed. |

## Phase 5.7 checklist

| Area | Status | Notes |
|---|---|---|
| Official `#000919` brand color | **Implemented / verified** | Updated `frontend/src/styles/index.css` tokens (`--color-navy`, `--color-cedar`, `--color-forest` → `#000919`; hover `#0F1E3A`; deep `#00050E`) and aligned `AdminUi.jsx`, `AdminLayout.jsx`, `ProductColorManager.jsx`, and `AdminManagementPage.jsx`. Verified zero remaining references to `#142C50`, `#172A20`, `#294333`, or `#1D3225` in `frontend/src`. Bright ivory/white storefront surfaces remain unchanged. |
| Category image upload (backend) | **Implemented / syntax checked** | Reused existing `detectImageSignature`, MIME/extension checks, `MAX_UPLOAD_SIZE_MB`, and UUID storage under `src/uploads/categories/` (no DB schema migration required since `categories.image_path` already exists). Added `POST /api/admin/categories/:id/image` and `DELETE /api/admin/categories/:id/image` with safe unlink of replaced/removed files and audit logging. |
| Category image upload (admin & storefront) | **Implemented / build verified** | Added `frontend/src/components/admin/CategoryImageUploadField.jsx` inside `CatalogPage` (`AdminManagementPage.jsx`) with file-type/size validation, live preview before saving, replace/remove actions, loading/error states, and thumbnail previews in the categories table. Updated `HomePage.jsx` category cards and `Navbar.jsx` category dropdown to render uploaded images with consistent rounded proportions. |
| Floating WhatsApp support widget | **Implemented / build verified** | Added `frontend/src/components/layout/FloatingSupportWidgets.jsx` mounted in `StoreLayout.jsx` (fixed bottom-right). Uses official WhatsApp SVG logo and `storeConfig.whatsappNumber` (no hardcoded fallback number). Rotates every 3 seconds with fade + vertical slide animation between `"Need any help?"`, `"Don't hesitate to contact us."`, and `"Customer support 24/24."` (with Arabic translations). Dismiss (`X`) persists in `sessionStorage` without hiding the WhatsApp button; message bubble hides on `/checkout` to avoid overlapping checkout controls. |
| Floating search shortcut | **Implemented / build verified** | Added circular floating search button directly above the WhatsApp button. Dispatches `arz:focus-search`; `Navbar.jsx` smoothly scrolls to the top, opens mobile search when `< 768px`, and focuses `#store-search` / `#mobile-store-search` without duplicating search logic. |
| Global rounded design system & motion | **Implemented / build verified** | Added `--radius-control` (`10px`), `--radius-media` (`14px`), `--radius-card` (`16px`), `--radius-panel` (`20px`), and `--radius-pill` (`9999px`) tokens and subtle CSS animations (`arz-menu-in`, `arz-bubble-in`, `arz-support-phrase`) honoring `prefers-reduced-motion`. Applied across buttons, fields, product/category cards, mega menus, drawers, cart, checkout, confirmation, contact, and about panels. |
| Frontend production build & backend syntax check | **Verified** | `npm run check:backend` and `node --check` on all edited backend files passed. `npm --prefix frontend run build` passed (`dist/assets/index-EBspQ9Aw.css`, `dist/assets/index-DKy1T0ms.js`). Vite retains its existing non-failing >500 kB chunk-size advisory. |
| Automated backend tests | **Not rerun in this pass** | Added `backend/tests/categoryImage.integration.test.js` targeting `arz_accessories_v2_test`, and syntax-checked it. Execution of `npm --prefix backend test` was denied outside the sandbox during this session and was not rerun. Previously recorded Phase 5.6 results (5 files, 52 tests passed) remain below. |
| Live browser visual verification | **Not rerun in this pass** | Visual checks across desktop/tablet/mobile viewports were not executed via a browser session in this pass. |

## Phase 5.6 checklist

| Area | Status | Notes |
|---|---|---|
| Brand colors (navy palette) | **Implemented / verified** | Replaced the green announcement bar, hero/promotional banners, footer, and storefront accent tokens (`#172A20` / `#294333` / `#1D3225`) in `frontend/src/styles/index.css`, `Navbar.jsx`, `Footer.jsx`, `HomePage.jsx`, and `CatalogPage.jsx` with `#142C50` (deep `#0E203A`, hover `#1E3E6E`) and bright ivory/white surfaces (`#F5F2EC` / `#FFFEFB`). No logo image file exists in the workspace (the header/footer use the typographic `A` monogram). |
| Admin color management | **Implemented / build verified** | Added `frontend/src/components/admin/ProductColorManager.jsx` inside `AdminManagementPage.jsx` (`ProductsPage` and `MediaPage`). Admins can enable/disable colors, add unlimited colors with EN/AR display names, pick colors via native color picker or HEX input, edit SKU/price override/stock/active/track flags, reorder colors, remove colors safely, and upload/replace/delete color-specific images. Existing non-color variants remain accessible via the collapsible advanced JSON section. Admin `OrdersPage` displays preserved color swatches per order item. |
| Customer color swatches | **Implemented / build verified** | Added `frontend/src/utils/productColors.js` and accessible keyboard-friendly `frontend/src/components/catalog/ColorSwatches.jsx` (`role="radiogroup"`, arrow-key navigation, selection ring, tooltips, `aria-label`, light-color borders, out-of-stock indicator). Integrated into `ProductCard.jsx` (up to 5 swatches + `+N`, live image/price preview, links with `?variant=`), `ProductDetailPage.jsx` (all colors, updates image/price/stock, blocks add-to-cart without a valid selection), `useFreshCart.js`, `CartLine.jsx`, `CheckoutPage.jsx`, and `OrderConfirmationPage.jsx`. |
| Backend & database integrity | **Implemented / tested** | Reused existing `product_variants`, `product_attributes`, `product_attribute_values`, `variant_attribute_values`, and `product_images.variant_id` tables (no migration required). Added HEX validation/normalization in `product.validator.js`, cross-product HEX collision protection in `attribute.service.js`, variant `imagePath`/`images` hydration in `product.service.js`, and authoritative variant `image_path` + `selected_options_json.color` / `attributes` persistence in `order.service.js`. |
| Automated backend tests | **Verified** | Added `backend/tests/colorVariants.integration.test.js`. With `DB_NAME=arz_accessories_v2_test` and `TEST_DB_NAME=arz_accessories_v2_test`, `npm --prefix backend test` passed **5 test files, 52 tests, 0 failures**. |
| Backend syntax & frontend build | **Verified** | `npm run check:backend` and `node --check` on all edited backend files passed. `npm --prefix frontend run build` passed (`dist/assets/index-BT1tfQ25.js`, `dist/assets/index-DsJ2Ghyj.css`). Vite retains its existing non-failing >500 kB chunk-size advisory. |
| Live/browser visual check | **Not rerun in this pass** | No browser subagent check or order submission against a running frontend was performed in this pass; UI flows are build-verified and all API/inventory/checkout behaviors are covered by automated integration tests on `arz_accessories_v2_test`. |

## Phase 5.5 checklist

| Area | Status | Notes |
|---|---|---|
| Design system | **Implemented** | `frontend/src/styles/index.css` defines the ivory/forest/bronze palette, shared editorial typography, spacing, fields, buttons, focus states, and reduced-motion behavior. Existing EN/AR fonts and RTL support are retained. |
| Header and navigation | **Implemented / browser checked** | `frontend/src/components/layout/Navbar.jsx` and `LanguageSwitcher.jsx` provide responsive search, dynamic category and generation-grouped iPhone menus, cart count, language toggle, and mobile navigation. Fixed mobile brand clipping by keeping the language control out of the narrow header and compacting its controls. |
| Homepage | **Implemented / browser checked** | `frontend/src/pages/HomePage.jsx` retains API-backed hero/promotional banners, featured/new/best-seller collections, and categories; includes brand and service sections. Category cards use live data and are visually limited to eight on the homepage, with the full catalog still accessible from Shop. No stock or fabricated product photos were added. |
| Catalog and product cards | **Implemented / browser checked** | `frontend/src/pages/CatalogPage.jsx`, `frontend/src/components/catalog/CatalogFilters.jsx`, and `ProductCard.jsx` use the existing APIs for search, URL-backed sorting and filters, responsive filter drawer, pagination, prices, availability, and variants. Fixed mobile filter apply behavior and prevented an API error from also rendering the empty-results state. |
| Product detail | **Implemented / browser checked** | `frontend/src/pages/ProductDetailPage.jsx` uses real product/gallery/variant/model/related-product data and preserves cart identifiers and quantity selection. Test-database variant and stock options rendered; final prices and stock remain server-authoritative at checkout. |
| Cart, checkout, confirmation | **Implemented / browser checked** | `CartLine.jsx`, `CartPage.jsx`, `CheckoutPage.jsx`, and `OrderConfirmationPage.jsx` were visually refreshed while retaining persistent cart and freshness checks, idempotency key submission, COD, and server-returned confirmation data. A real test-DB item was added to the browser cart; no order was submitted during this design task. |
| Footer and information pages | **Implemented / browser checked** | `Footer.jsx`, About, Contact, Privacy, Refund, Terms, and Not Found pages use consistent editorial layouts and retain existing links/content. |
| Localization and accessibility | **Implemented / checked** | Added English/Arabic labels and count plural forms, native labels, visible focus styles, accessible filter dialog controls, and reduced-motion handling. |
| Admin regression | **Smoke checked** | `/admin` still renders the existing unauthenticated sign-in experience. No admin functionality or backend code was changed. |
| Browser verification | **Passed** | Desktop and mobile previews captured. Product detail with live variants, mobile filter open/apply, API search (`Phase 4 Test Product`, 9 matches), cart revalidation, and static routes were exercised against the already-running local test-database API. No page JavaScript errors were observed. Home, catalog/filter drawer, and product detail had no horizontal overflow at 375px; the Arabic homepage also switched to RTL without overflow. |
| Frontend build | **Passed** | `npm run build` from `frontend/` passed. Vite still reports the existing main bundle-size advisory (>500 kB); it is non-failing and was not broadened into a code-splitting change. |
| Backend automated tests | **Not rerun** | This phase changes frontend presentation and client-side UI only; no backend files or database data were changed. Previously recorded Phase 5 test results remain in the section below. |

### Phase 5.5 remaining design notes

- Several records in the isolated test database have no product or banner image. The storefront uses its deliberate typographic brand fallback rather than inserting placeholder/stock imagery. Production image coverage still depends on the store's actual media records.
- The frontend package has no automated UI-test script. Verification for this pass used a production build and live browser workflows; no guest order was placed.
- No production database, deployment, or backend functionality was changed.

## Phase 5 checklist

| Area | Status | Notes |
|---|---|---|
| Dynamic homepage hero and promotional banners | **Implemented / verified** | `GET /api/banners` reads currently active, in-window rows from the existing `banners` table. `frontend/src/pages/HomePage.jsx` uses the first row for its hero and remaining rows for promotion cards; with no rows, it shows the brand fallback rather than fake products. A temporary banner was inserted into and removed from `arz_accessories_v2_test` to verify actual rendering. |
| Featured, New Arrivals, Best Sellers | **Implemented / verified** | The homepage calls the existing `/api/products/featured`, `/new-arrivals`, and `/best-sellers` endpoints through `frontend/src/services/catalogService.js`, with independent loading, error/retry, and empty states. |
| Dynamic categories | **Implemented / verified** | Homepage and shop fetch category records from `GET /api/categories`; category names and links are not hardcoded. |
| Shop search, filters, sorting, and pagination | **Implemented / verified** | `frontend/src/pages/CatalogPage.jsx` uses the existing products API for search, category/subcategory, price, availability, sorting, and pagination. The `iphoneModel` filter now survives URL hydration and form submission. |
| Shop by iPhone | **Implemented / verified** | Desktop mega menu, mobile menu, and shop filter load active models from `GET /api/iphone-models` and group them by the database-provided generation. No model list is hardcoded. |
| Product detail, variants, gallery, stock, related products | **Implemented / verified** | Details load from `GET /api/products/:slug`, including images, variant pricing, iPhone compatibility, and stock. Related items use the existing category filter on `GET /api/products`. Variant-specific availability now drives the stock badge and add-to-cart state. |
| Persistent cart and price/stock validation | **Implemented / verified** | Existing `CartContext` persistence and `useFreshCart` revalidation are retained. Browser check selected a real variant, displayed its server price and stock, rejected an out-of-stock option, and refreshed the cart from the test API. Checkout continues to submit IDs and quantities only; the server remains authoritative for order prices and stock. |
| Store currency | **Implemented** | Public `GET /api/settings/public` supplies the currency used throughout product, cart, and checkout price formatting. A visible notice is shown if public settings cannot be verified. |
| Responsive storefront | **Browser checked** | iPhone model navigation, catalog filters, and product/cart views were checked at a 390px mobile viewport. The measured document width remained within the viewport. |
| Automated backend tests | **Verified** | `npm --prefix backend test` — **4 files passed, 44 tests passed, 0 failures** on `arz_accessories_v2_test`. Includes public banner scheduling/visibility checks. |
| Frontend production build | **Verified** | `npm run build:frontend` passed. Vite reports the existing main bundle is slightly above its 500 kB advisory threshold; this did not fail the build. |
| Banner editing UI / live database compatibility | **Not implemented / not verified** | The storefront reads the existing banner schema, but this phase does not add banner editing to the admin dashboard. No live/staging schema inspection, production data change, migration, or deployment was performed. |

### Phase 5 browser evidence

- On the isolated test database, the homepage displayed dynamic categories and real best-seller product records. Empty Featured/New Arrivals sections showed their empty state because the test database had no qualifying records.
- The database-backed Shop by iPhone menu navigated to `?iphoneModel=iphone-16-pro`; the storefront displayed 9 compatible products. Applying a maximum price filter preserved the model filter in the URL.
- A real variant product detail showed variant-specific prices and compatibility. An out-of-stock variant was not addable; an available variant was added to the persistent cart, where its current price and stock were revalidated from the API.
- A temporary, test-only banner title/subtitle/button rendered in the hero and was removed from the isolated database after the check.
- At 390px viewport width, the shop filter flow remained usable without horizontal document overflow. No guest order was placed during this phase; backend guest checkout authority and order behavior remain covered by Phase 3/3.5 verification and the existing integration suite.

## Phase 4 checklist

| Area | Status | Notes |
|---|---|---|
| Admin authentication and route protection | **Implemented / verified** | `frontend/src/layouts/AdminLayout.jsx` checks the HttpOnly-cookie session and filters routes/navigation by permissions. Admin APIs use authentication and RBAC middleware. Browser check confirmed an unauthenticated `/admin` session receives the sign-in screen. |
| Overview and sales analytics | **Implemented / verified** | `GET /api/admin/dashboard/summary` and `GET /api/admin/analytics/sales` aggregate database orders, products, inventory, revenue, recorded cost, and gross profit. Profit is omitted when underlying cost data is incomplete. |
| Product management | **Implemented / verified** | `GET/POST /api/admin/products`, `GET/PUT/PATCH/DELETE /api/admin/products/:id`; UI supports create, edit, archive, descriptions, merchandising flags, category/subcategory, optional compatibility, and simple/variant payloads. Browser checks verified create, price/description/merchandising edits, and archive on test-DB data. |
| Images and uploads | **Implemented** | `POST /api/admin/products/:id/images` supports multiple files; image endpoints select a primary image and delete images. Existing upload validation checks permitted image formats and file signatures. |
| Inventory and movement history | **Implemented / verified** | `GET /api/admin/inventory`, `/movements`, `/low-stock`, `/out-of-stock`, and `POST /api/admin/inventory/adjust` are transactional and permission-protected; the dashboard lists stock and movements. |
| Orders and customers | **Implemented / verified** | Protected order list/detail/status/note endpoints are integrated. Customer list/detail/status endpoints include registered and guest-order-derived records. |
| Categories, collections, coupons, and iPhone models | **Implemented / verified** | Admin CRUD pages use the corresponding `/api/admin/categories`, `/collections`, `/coupons`, and `/iphone-models` APIs. Browser checks created an automatic collection and assigned a product to a manual collection. Coupon usage validation remains server-side. |
| Store settings | **Implemented / verified** | `/api/admin/settings` uses the existing settings service and `settings.manage` permission. |
| Admin users, roles, and permissions | **Implemented / verified** | `/api/admin/access` supports protected account and role/permission operations. Access-management APIs are additionally restricted to active super-admins; the last active super-admin cannot be disabled. |
| First Super Admin bootstrap | **Implemented / safeguards tested** | `npm --prefix backend run admin:create` is interactive and one-time. It requires `NODE_ENV=development`, a loopback DB host, and a non-test/non-production DB name; it hides and confirms the user-entered password, hashes it with bcrypt, and serializes bootstrap attempts with a database lock. The command was not run against the user's local database. |
| Sensitive-data authorization | **Implemented / verified** | Product cost fields require `analytics.view`; order/customer PII and customization notes require `customers.view`; tracking tokens are not returned by admin order details. Financial dashboard values are withheld from users without `analytics.view`. |
| Responsive dashboard UI | **Implemented / browser checked** | Admin workspace uses reusable components in `frontend/src/components/admin/AdminUi.jsx` and a responsive navigation/layout. Browser visits to analytics, inventory, orders, customers, catalog, coupons, models, settings, and access pages loaded without API error notices. |
| Automated backend tests | **Verified** | `DB_NAME` and `TEST_DB_NAME` explicitly set to `arz_accessories_v2_test`; `npm --prefix backend test` passed **4 files, 43 tests, 0 failures**. |
| Frontend production build | **Verified** | `npm run build:frontend` passed after fixing nested admin route paths. |
| Live database or production changes | **Not performed** | No production data was modified, no production migration was run, and nothing was deployed. |

### Phase 4 admin API groups

- Overview/analytics: `/api/admin/dashboard/summary`, `/api/admin/analytics/sales`
- Product media: `/api/admin/products` and nested image upload, primary-image, reorder, and delete operations
- Inventory: `/api/admin/inventory`, `/movements`, `/low-stock`, `/out-of-stock`, `/adjust`
- Orders/customers: `/api/admin/orders`, `/api/admin/customers`
- Taxonomy/promotions/configuration: `/api/admin/categories`, `/collections`, `/coupons`, `/iphone-models`, `/settings`
- Access management: `/api/admin/access/users`, `/roles`, and role-permission operations (super-admin only)

The full endpoint catalog and authorization requirements are documented in `docs/API_DOCUMENTATION.md`.

## Phase 3 checklist

| Area | Status | Notes |
|---|---|---|
| Product catalog CRUD, categories/subcategories, images, variants, attributes | **Implemented** | Admin endpoints support create/read/update/archive, bilingual product content, generic variants, optional iPhone compatibility, product images, and dynamic attributes. |
| Product discovery | **Implemented** | Public product list/detail, search, filters, pagination, featured products, new arrivals, and best sellers. |
| Inventory | **Implemented** | Initial stock movements, variant stock, transactional adjustment, movement history, low/out-of-stock listings, idempotency, and non-negative stock guards. |
| Guest checkout and orders | **Implemented** | Database-authoritative prices, order/item snapshots, COD and historical Whish compatibility, tracking, order idempotency, and transactional stock deduction. |
| Cancellation and stock restoration | **Implemented** | Restoration is guarded against repeat cancellation and orders that never deducted stock. |
| Security and validation | **Implemented** | Admin authentication/RBAC, Zod request validation, rate limiting, centralized error handling, secure binary image checks, and private cost fields. |
| API documentation | **Implemented** | See `docs/API_DOCUMENTATION.md`. |
| Automated backend tests | **Verified** | `npm --prefix backend test`: 2 files passed, 34 tests passed, 0 failed on `arz_accessories_v2_test`. |
| Backend syntax check | **Verified** | `npm run check:backend` passed. |
| Existing/live database migration compatibility | **Not verified** | No live or staging database inspection/migration was performed. The legacy structure-only export is not proof of deployed schema or data. |
| Frontend catalog and dynamic categories | **Verified** | Home and shop pages load real products and categories. Search, category and price filters, sorting, and pagination use the public catalog API. |
| Product detail and variants | **Verified** | Product pages load by API slug, display server data, and support variant selection. A variant product appeared in the cart with its selected option and `$19.75` price. |
| Cart and guest checkout | **Verified** | Cart retains product/variant identifiers and quantities, refreshes availability before checkout, and submits to `POST /api/orders` without client-supplied prices. The order confirmation uses the returned order number and total. |
| Storefront states | **Verified** | Browser checks confirmed loading/data display, empty search results, an unavailable product, and a visible API error with retry action. |
| Frontend production build | **Verified** | `npm run build:frontend` passed after the Phase 3.5 changes and again after the Phase 4 admin route correction. |
| Guest purchase end-to-end | **Verified** | On `arz_accessories_v2_test`, order `ARZ-20261227-E57100` contained two units at `$12.34` each (`$24.68` total); stock fell from 5 to 3 and one `-2` sale movement was recorded. |

## Implemented API groups

- Public catalog: `GET /api/products`, `/api/products/search`, `/api/products/featured`, `/api/products/new-arrivals`, `/api/products/best-sellers`, `/api/products/:slug`
- Public reference data: `/api/categories`, `/api/collections`, `/api/iphone-models`, `/api/settings/public`
- Guest orders: `POST /api/orders`, `GET /api/orders/track`
- Admin products/images: `/api/admin/products` and nested image operations
- Admin taxonomy and product metadata: `/api/admin/categories`, `/api/admin/collections`, `/api/admin/iphone-models`, `/api/admin/attributes`
- Admin stock: `/api/admin/inventory`, `/movements`, `/low-stock`, `/out-of-stock`, `/adjust`, `/:productId`
- Admin orders: `/api/admin/orders` and status, notes, invoice operations
- Admin access/settings: `/api/admin/auth`, `/api/admin/settings`

See `PHASE_3_AUDIT.md` for inspected files, evidence, and database safety findings.

## Phase 3.5 integration evidence

- The storefront uses `frontend/src/services/catalogService.js` for `GET /api/products`, product detail, and `GET /api/categories`; catalog search and filters were checked in the browser against test-database records.
- `frontend/src/pages/CheckoutPage.jsx` submits a guest order to `POST /api/orders` with product/variant identifiers and quantities, not submitted prices. The backend-calculated confirmation was verified in the browser and against the isolated test database.
- A test product created through the admin API appeared on the home/catalog pages and was purchased in the browser. The browser also verified a selected variant in the cart, category/price filtering, no-results and unavailable-product states, and the API error/retry presentation.
- No production data was changed. The browser end-to-end purchase is a manual integration check, not an additional automated test case; the backend automated suite remains the previously verified 34 tests.

## Safe local commands

1. Copy `backend/.env.example` to `backend/.env` and set credentials for a local development database.
2. Run migrations/seeds only against that local database after checking `DB_NAME`.
3. Run backend API and frontend dev servers in separate terminals using `npm run dev:backend` and `npm run dev:frontend`.
4. Run automated tests with `npm --prefix backend test`. Vitest config and its test helper target the separate `arz_accessories_v2_test` database; the configured DB account needs permission to create/use it.
5. Run `npm run check:backend` and `npm run build:frontend` for syntax/build verification.

**No production migration was run.** Before migrating an existing deployment, inspect its schema read-only and test a reviewed migration on a staging copy. In particular, `CREATE TABLE IF NOT EXISTS` does not extend an existing legacy table.
