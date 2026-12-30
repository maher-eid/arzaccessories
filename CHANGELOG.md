# Changelog

All notable changes to Arz Accessories 2.0 are documented in this file.

## [0.5.8] - 2026-12-29 — Static Pickup Information
### Changed
- Removed product-level pickup persistence and its runtime SQL, validation, API response, and Admin editor dependencies. Product create/update no longer requires a pickup column.
- Product details now always show the static Tripoli - Deir Ammar pickup message near inventory and delivery controls; removed the store-settings gate and Admin pickup controls.
- Kept migration 007 unchanged because applied migrations are checksum-verified; its legacy column/settings are unused by current application code. No schema migration was added and no production database was touched.

### Verification
- Backend tests: **7 files passed, 63 tests passed** on `arz_accessories_v2_test`; product CRUD and Admin dashboard/API integration coverage passed.
- Browser verification on the isolated test API confirmed product details show both static pickup lines. Frontend production build passed; the existing Vite chunk-size advisory remains.
- No migration or database operation was run for pickup, and nothing was deployed.

## [0.5.7] - 2026-12-29 — Product Image Schema Reconciliation
### Fixed
- Added additive migration `008_reconcile_product_images_secondary_role.sql` to ensure `product_images.is_secondary` exists as `TINYINT(1) NOT NULL DEFAULT 0` without altering existing primary-image flags or rows.
- Applied the migration only to `arz_accessories_v2_test`. That database already had the column and migration 007 recorded, so migration 008 safely no-oped for the column and recorded the reconciliation migration.
- Made the pickup integration assertion compare the global setting before and after the product-only update, so the test is independent of pre-existing test-database settings.

### Verification
- Confirmed `DATABASE()` was `arz_accessories_v2_test` on MariaDB 10.4.32 before running migrations. The immediate pre/post-migration image snapshot (before tests) was unchanged: 5 total, 4 primary, 1 secondary.
- Backend tests: **7 files passed, 64 tests passed**; backend checks and frontend production build passed.
- Product listing and detail APIs returned successfully; detail returned primary and secondary image paths. Admin image-role selection, replacement, clearing, and collision prevention passed integration tests. Browser hover check switched opacity from primary to secondary.
- No production database was accessed or modified, and nothing was deployed. If the reported error persists, the affected runtime is using a different database; verify its configured database before applying migrations there.

## [0.5.6] - 2026-12-29 — SMTP Guidance, Pickup Details & Product Image Enhancements
### Added
- Added a safe SMTP verification command, documented backend-only Gmail STARTTLS/App Password settings, and explicit missing-configuration logging while preserving the order inbox.
- Replaced the product-detail iPhone model dropdown with database-driven selectable buttons that default to the first product-compatible model without changing color-variant selection requirements.
- Added opt-in store and product pickup settings, with pickup details shown only when both are enabled.
- Added persisted secondary hover-image selection from existing product media, primary/secondary conflict protection, and touch-safe product-card transitions across shared product-card surfaces.
- Added additive migration `007_product_images_and_pickup.sql`; pickup defaults off and existing images/products are retained.

### Verification
- Backend tests: **7 files passed, 64 tests passed** on `arz_accessories_v2_test`; backend checks and changed-file syntax checks passed.
- Frontend production build passed. Browser checks confirmed first-compatible model selection and changing it at 390px with no horizontal overflow, pickup eligibility copy, admin image roles, desktop hover opacity (`primary: 0`, `secondary: 1`), and primary-only rendering when a secondary image is absent; product-card, product-detail, and admin-selector screenshots were captured.
- Missing SMTP configuration guidance was verified with blank environment overrides. Gmail connectivity/authentication and actual delivery remain unverified because no credentials were provided; no real customer email was sent.
- No production database was modified and nothing was deployed.

## [0.5.5] - 2026-12-28 — Phase 5.7 Storefront, Shipping & Order Notifications
### Added
- Added managed homepage banner uploads, replacement, activation, ordering, and deletion, plus responsive storefront hero/banner presentation and product-specific WhatsApp inquiries.
- Added configurable delivery-area rates and a default fee with server-side quotes; order shipping amounts remain immutable snapshots on each order.
- Added a transactional order-notification outbox with retry/backoff and optional SMTP delivery to the configured store inbox.
- Added migration `006_phase5_7_shipping_and_order_notifications.sql` for the additive shipping and notification tables.

### Verification
- `npm --prefix backend test` — **7 files passed, 62 tests passed**, on `arz_accessories_v2_test`.
- `npm --prefix backend run check` — passed.
- `npm --prefix frontend run build` — passed; the existing Vite chunk-size advisory (>500 kB) remains.
- Migration status for `arz_accessories_v2_test`: migrations 001–006 applied with matching checksums; migration 006 was applied only to this isolated test database.
- Banner upload/replace/disable/reorder/delete, shipping quote and order snapshots, and notification queue success/failure paths were integration-tested. Browser checks at desktop and 390px mobile widths found no horizontal overflow; product-specific WhatsApp inquiry links were verified.
- SMTP is not configured in this environment, so no real email was sent. No production database was modified and nothing was deployed.

## [0.5.4] - 2026-12-27 — Store Branding, Announcements & Shopping Refinements
### Added
- Added `backend/src/services/branding.service.js`, admin logo upload/remove endpoints, and additive migration `database/migrations/005_storefront_branding_announcements.sql` for persistent desktop/mobile logo paths, bounded display dimensions, and editable announcement defaults in the existing settings table.
- Added Admin Dashboard → Store Settings → Branding controls for secure desktop/mobile logo preview/upload/replace/remove, dimension settings, and announcement message add/edit/delete/enable/reorder.
- Added the single continuous, hover-pausable, reduced-motion-aware and RTL-aware storefront announcement ticker. The initial customer-support message is phrased without a 24/7 commitment; replaced the existing WhatsApp bubble's `24/24` claim with neutral copy.
- Added shared `BrandLogo` use in header/footer and migrated public store settings to expose saved branding and enabled ticker data.
- Added `backend/tests/branding.integration.test.js` for valid/invalid uploads, replacement cleanup, removal, persistence, announcement settings, and dimension bounds.

### Changed
- Set the storefront canvas to pure white (`#FFFFFF`), switched muted surfaces and accent colors to neutral greys, and added responsive section/grid spacing tokens.
- Increased shared product image presentation across cards, catalog/home/related sections, cart lines, and details while using `object-contain` to preserve product imagery. Reduced excess shared spacing and corrected the home category grid's narrow-screen overflow.
- Kept Add to Cart disabled until a valid variant is explicitly selected; reset the gallery to the product image when a selected variant has no dedicated image.
- Strengthened checkout validation to require a variant if any active variant rows exist, even if a product's `has_variants` flag is inconsistent.
- Added `VITE_API_PROXY_TARGET` as an optional dev proxy override for using a backend on a non-default local port.

### Verification
- `npm --prefix backend test` — **7 files passed, 59 tests passed, 0 failures**; Vitest and integration fixtures ran against `arz_accessories_v2_test`.
- `npm run check:backend` and syntax checks for edited backend modules — passed.
- `npm --prefix frontend run build` — passed; the existing non-failing Vite chunk-size advisory remains.
- Browser verification at desktop and 390px mobile widths: screenshots captured; ticker pause/resume, reduced motion, RTL direction, mobile overflow, mandatory color selection, exact variant ID in cart, and simple-product cart behavior checked.
- No production data was modified, no deployment occurred, and Phase 6 was not started.

## [0.5.3] - 2026-12-27 — Official #000919 Branding, Rounded System, Category Images & Floating Widgets
### Added
- Added `POST /api/admin/categories/:id/image` and `DELETE /api/admin/categories/:id/image` reusing the existing binary magic-byte image validation, MIME/extension checks, size limits (`MAX_UPLOAD_SIZE_MB`), UUID filenames under `src/uploads/categories/`, safe file unlink on replace/remove, and audit logging.
- Added `frontend/src/components/admin/CategoryImageUploadField.jsx` to Admin Dashboard category creation/editing with client-side validation, preview before saving, replace, remove (deferred until save so Cancel is safe), loading/error states, and thumbnail previews in the categories table.
- Added `frontend/src/components/layout/FloatingSupportWidgets.jsx` in `StoreLayout.jsx` with:
  - Fixed bottom-right WhatsApp button using the official WhatsApp SVG logo and `storeConfig.whatsappNumber`.
  - Smooth fade/vertical-slide message bubble rotating every 3 seconds between `"Need any help?"`, `"Don't hesitate to contact us."`, and `"Customer support 24/24."` (EN/AR localized), dismissible per browsing session via `X` without removing the WhatsApp button, and hidden on `/checkout`.
  - Circular floating search shortcut above WhatsApp that dispatches `arz:focus-search` to smoothly scroll to the sticky header, open mobile search on small screens, and focus the existing search input.
- Added global rounded border-radius tokens (`--radius-control`, `--radius-media`, `--radius-card`, `--radius-panel`, `--radius-pill`) and subtle reduced-motion-safe animations (`arz-menu-in`, `arz-bubble-in`, `arz-support-phrase`) in `frontend/src/styles/index.css`.
- Added `backend/tests/categoryImage.integration.test.js` covering category image upload, spoofed-file rejection (`422`), replace with old-file cleanup, remove, and public API exposure on `arz_accessories_v2_test`.

### Changed
- Updated the official primary brand color to **`#000919`** (hover `#0F1E3A`, deep `#00050E`) across storefront tokens and admin UI components (`AdminUi.jsx`, `AdminLayout.jsx`, `ProductColorManager.jsx`, `AdminManagementPage.jsx`), replacing the previous `#142C50` and emerald/green accents.
- Updated shared storefront components, cards, images, buttons, inputs, mega menus, filter drawers, cart lines, checkout, confirmation, contact, and about panels to use consistent rounded corners and smooth hover/entrance transitions.
- Updated `HomePage.jsx` category cards and `Navbar.jsx` category dropdown to display uploaded category images with consistent rounded proportions and readable contrast overlays.
- Added extra bottom spacing to the mobile footer copyright row to prevent overlap with floating bottom-right widgets.

### Verification
- `npm run check:backend` and `node --check` on all edited backend files (including `categoryImage.integration.test.js`) — passed.
- `npm --prefix frontend run build` — passed (`dist/assets/index-EBspQ9Aw.css`, `dist/assets/index-DKy1T0ms.js`; existing non-failing >500 kB chunk-size advisory remains).
- Verified zero remaining references to `#142C50`, `#172A20`, `#294333`, or `#1D3225` in `frontend/src`.
- `npm --prefix backend test` was **not rerun** in this pass because permission to run the unsandboxed DB-backed test command was denied by the user. No schema migration was required, no Phase 6 work was started, no production data was modified, and nothing was deployed.

## [0.5.2] - 2026-12-27 — Design Refinement & Product Color Swatches
### Added
- Added `frontend/src/components/admin/ProductColorManager.jsx` for visual color-option management in the Admin Dashboard: toggle colors on/off per product, add/edit/remove unlimited colors, EN/AR display names, native color picker synced with HEX input, SKU, optional price override, stock quantity, tracking/active toggles, reordering, and per-color image upload/preview/deletion.
- Added optional color/variant linking dropdown in the Admin Image Library (`MediaPage`) and preserved color swatch display in Admin order item details.
- Added `frontend/src/utils/productColors.js` and accessible, keyboard-friendly `frontend/src/components/catalog/ColorSwatches.jsx` (`role="radiogroup"`, arrow keys, tooltips, `aria-label`, selection ring, light-color contrast border, out-of-stock indicator).
- Added circular color swatches to `ProductCard.jsx` (capped at 5 + `+N`, live image/price preview, links to `?variant=`), `ProductDetailPage.jsx` (all available colors, live image/price/stock update, blocks adding to cart without a valid selection), `CartLine.jsx`, `useFreshCart.js`, `CheckoutPage.jsx`, and `OrderConfirmationPage.jsx`.
- Added EN/AR localization keys for color labels, prompts, and overflow counts.
- Added `backend/tests/colorVariants.integration.test.js` covering HEX validation/normalization, collision-free shared color names, per-color images, editing/reordering/deactivation, authoritative checkout color & image preservation, variant stock deduction, missing/out-of-stock rejection, and products without color options.

### Changed
- Replaced the storefront's green announcement bar, hero banner, promotional banners, footer, and brand accent tokens (`#172A20`, `#294333`, `#1D3225`) with a dark navy palette anchored on `#142C50` (`#0E203A` deep, `#1E3E6E` hover) while keeping bright warm-ivory/white content backgrounds (`#F5F2EC` / `#FFFEFB`) and high-contrast light/sand text.
- Made the navy announcement bar visible across mobile and desktop viewports.
- Backend `product.validator.js` now validates and normalizes HEX swatch values (including `#RGB` to `#RRGGBB`) for color attributes (`422 VALIDATION_ERROR` on invalid HEX).
- Backend `attribute.service.js` backfills missing `swatch_value` and derives a deterministic hex-suffixed `value_code` when two products reuse the same color name with different HEX values so products never overwrite each other.
- Backend `product.service.js` hydrates `variant.imagePath` and `variant.images` from existing `product_images.variant_id` associations.
- Backend `order.service.js` stores the selected variant's image path in `order_items.image_path` (falling back to the product's primary image) and authoritatively writes `color` and `attributes` into `order_items.selected_options_json` (ignoring client-spoofed values).

### Verification
- `npm --prefix backend test` with `DB_NAME` and `TEST_DB_NAME` set to `arz_accessories_v2_test` — **5 test files passed, 52 tests passed, 0 failures**.
- `npm run check:backend` and `node --check` on modified backend files — passed.
- `npm --prefix frontend run build` — passed (existing non-failing >500 kB chunk-size advisory remains).
- Verified zero remaining references to the old green hex codes (`#172A20`, `#294333`, `#1D3225`) in `frontend/src`.
- Note: No logo image file is present in the workspace (header/footer use the typographic `A` monogram). No schema migration was required, no Phase 6 work was started, no production data was modified, and nothing was deployed.

## [0.5.1] - 2026-12-27 — Phase 5.5 Premium Storefront UI/UX
### Added
- Established the storefront's warm ivory, forest, and bronze design system with shared typography, spacing, fields, buttons, focus states, and reduced-motion behavior.
- Redesigned the shared header, dynamic category/iPhone navigation, footer, editorial homepage, catalog filters, product cards, product detail, cart, checkout, order confirmation, and informational pages.
- Added translated English/Arabic storefront labels and plural-aware product counts; compacted the mobile header and limited homepage category cards to a focused dynamic selection.

### Fixed
- Prevented the mobile language toggle from compressing the brand lockup and fixed mobile filter submission so it applies then closes reliably.
- Kept catalog API failures from rendering a misleading no-products empty state alongside the error.

### Verification
- `npm run build` in `frontend/` — passed; Vite reports a non-failing main-bundle-size advisory above 500 kB.
- Browser previews captured at desktop and mobile sizes. Against the local backend configured for `arz_accessories_v2_test`, verified live product/category content, variant detail, mobile filters/apply, search (9 test-DB matches), adding a product to the cart, and cart price/stock refresh.
- Visited About, Contact, Privacy, Refund, Terms, Cart, Checkout, Confirmation, Not Found, and `/admin`; no page JavaScript errors were observed and the admin still showed the protected sign-in experience.
- No order was submitted in this phase. No backend code, database data, production system, or deployment was changed. Backend tests were not rerun because backend code was unchanged; the frontend package has no automated UI-test script.
- Test-database product/banner records inspected in the browser include missing media; no placeholder or stock photography was introduced.

## [0.5.0] - 2026-12-27 — Phase 5 Dynamic Storefront
### Added
- Connected the homepage to the existing featured, new-arrival, best-seller, category, iPhone-model, and public-settings APIs; added real database-backed hero/promotion banner reads from the existing `banners` table.
- Added generation-grouped desktop and mobile Shop by iPhone navigation, and preserved the selected `iphoneModel` filter through catalog form submissions.
- Added related-product discovery through the existing product catalog API and made product stock messaging use the currently selected variant.
- Switched customer-facing product/cart/checkout price formatting to the public store currency setting.
- Added isolated-database integration coverage for active banner visibility and start/end scheduling.

### Verification
- `npm --prefix backend test` — **4 test files passed, 44 tests passed** on `arz_accessories_v2_test`.
- `npm run build:frontend` — passed; Vite reports a non-failing main-bundle size advisory slightly above 500 kB.
- Browser checks against a backend started with `DB_NAME=arz_accessories_v2_test` verified live categories/products, banner rendering, iPhone navigation/filter persistence, product variants, stock rejection, cart revalidation, and mobile layout at 390px.
- A temporary banner row used for browser verification was removed from the isolated test database. No order was placed, production data was not modified, and no migration or deployment was performed.

## [0.4.1] - 2026-12-27 — Local Super Admin Bootstrap
### Security
- Hardened `npm --prefix backend run admin:create` as an interactive, one-time local bootstrap: rejects non-development, non-loopback, test, production, and live targets; refuses command-line/environment credentials; and locks the seeded Super Admin role while checking for an existing account.
- Added hidden password entry and confirmation, strength validation, and bcrypt hashing (12 rounds). The command creates no default credentials.
- Documented local-only setup and sign-in instructions in the README.

### Verification
- `npm --prefix backend test` with `DB_NAME` and `TEST_DB_NAME` set to `arz_accessories_v2_test` — **4 test files passed, 43 tests passed**.
- `node --check` passed for the bootstrap script, safeguard module, and safeguard tests.
- The bootstrap command was not run against the user's configured database; account details must be entered locally at the prompts.

## [0.4.0] - 2026-12-27 — Phase 4 Protected Admin Dashboard
### Added
- Replaced the admin placeholder with a responsive, cookie-authenticated workspace for overview, products, image library, inventory, orders, customers, analytics, categories/collections, coupons, iPhone models, store settings, and administrator access.
- Added manual collection product assignment and automatic collection rule editing to the catalog workspace.
- Expanded product editing to cover descriptions, sale/compare-at price, merchandising flags, inventory controls, optional iPhone compatibility, and weights.
- Added protected dashboard summary, sales/profit analytics, customer management, coupon management, and admin user/role/permission APIs.
- Added repeat-safe Phase 4 permission migration and baseline seed mapping for promotion management.
- Added permission-based response redaction for product costs, customer/order private data, tracking tokens, and financial summary data.
- Added isolated-database integration coverage for Phase 4 admin permissions, financial/PII redaction, analytics, coupons, and administrator access.

### Verification
- `npm --prefix backend test` with `DB_NAME` and `TEST_DB_NAME` set to `arz_accessories_v2_test` — **3 test files passed, 40 tests passed**.
- `npm run build:frontend` — passed after the nested admin route correction.
- `npm run check:backend` — passed.
- Browser checks confirmed unauthenticated admin sign-in, real test-database dashboard statistics, module page loading, product create/update/archive and merchandising edits, manual collection assignment, automatic collection creation, and mobile navigation.
- No production data was changed, no production migration was run, and no deployment was performed.

## [0.3.2] - 2026-12-27 — Phase 3.5 Frontend & Backend Integration
### Added
- Connected the React storefront to the existing product, category, and guest-order APIs, including catalog search/filters, product details, variant-aware cart, checkout, and order confirmation.
- Added loading, empty, unavailable-product, and API error/retry states for the integrated storefront flows.

### Verification
- `npm run build:frontend` — passed after the Phase 3.5 changes.
- Browser integration checks against the backend configured for `arz_accessories_v2_test` verified live catalog data, dynamic category/price filtering, variant selection and cart price, empty/unavailable states, and API failure presentation.
- Completed a guest checkout in the browser: order `ARZ-20261227-E57100`, two items at `$12.34`, total `$24.68`; verified stock decreased from 5 to 3 and exactly one `-2` sale movement was recorded in the test database.
- No production data was modified. The browser purchase is an end-to-end integration check; it is not counted as an automated test.

## [0.3.1] - 2026-12-27 — Phase 3 Audit & Verification
### Added
- Added `PHASE_3_AUDIT.md` and `IMPLEMENTATION_STATUS.md` with inspected implementation evidence, verified endpoints, test results, and remaining database/frontend integration limitations.
- Added `backend/.env.example` with local-only database configuration guidance.

### Fixed
- Made the Vitest environment select `arz_accessories_v2_test` before application modules load. The test helper now lazily imports the migrator only after the test DB name is set.
- Added an integration assertion that the API's effective database name is the isolated test database.
- Updated local setup documentation to warn against production migrations and clarify the current frontend API integration scope.

### Verification
- `npm --prefix backend test` — 2 test files passed, 34 tests passed.
- `npm run check:backend` — passed.
- `npm run build:frontend` — passed.
- Tests ran with `DB_NAME` and `TEST_DB_NAME` explicitly set to `arz_accessories_v2_test`. No production migration was run.

## [0.3.0] - 2026-12-26 — Phase 3: Complete Backend, Database & E-Commerce APIs
### Added
- Non-destructive, checksum-tracked SQL migration system (`001_baseline_schema.sql`, `002_phase3_extensions.sql`, `003_constraints_and_attributes.sql`) and idempotent reference seed (`001_baseline_reference_data.sql`) targeting `arz_accessories_v2` (39 tables, 31 iPhone models X through 18 Pro Max excluding regular iPhone 18, EN/AR languages, RBAC roles/permissions, default attributes, configurable settings).
- Wired all public and admin Phase 3 REST API routes in `backend/src/routes/index.js`: products, categories, collections, iPhone models, product attributes, secure product image uploads, inventory management, guest orders & tracking, admin orders & invoices, admin authentication/RBAC, and store settings.
- Added automated Vitest + Supertest test suite (`backend/tests/unit.test.js`, `backend/tests/api.integration.test.js`) covering catalog CRUD, EN/AR content, variants, iPhone models, image magic-byte validation, inventory management, stock badge business rule, guest order price integrity, idempotency, concurrent oversell protection, cancellation restoration, historical `whish` compatibility, RBAC, and SQL injection defense.
- Added `docs/API_DOCUMENTATION.md` and `IMPLEMENTATION_STATUS.md`.

### Fixed
- Mounted previously unregistered Phase 3 route modules in `backend/src/routes/index.js` and updated `health.service.js` phase identifier.
- Added idempotent default bilingual product attributes to `database/seeds/001_baseline_reference_data.sql` so fresh databases seeded after migrations always populate EN/AR attribute translations.
- Fixed custom `?threshold=` filtering in `inventory.service.js` (`getLowStockInventory`) and added concurrent `ER_DUP_ENTRY` idempotency replay handling in `adjustInventory`.
- Aligned variant stock backorder handling in `order.service.js` with database-level `chk_variants_stock_non_negative`.
- Filtered category/subcategory product queries by `is_active = 1` for public catalog requests in `product.service.js`.
- Added `Content-Security-Policy: default-src 'none'` header to `/uploads` static file serving in `backend/src/app.js`.

## [0.2.0] - 2026-12-26 — Phase 2: Project Foundation
### Added
- Created complete project directory structure (`frontend/`, `backend/`, `database/`).
- Configured Express backend (`backend/src/`) with environment validation (`zod`), `mysql2/promise` connection pool & transaction helper, structured logging with secret redaction, `helmet`, CORS allowlist, rate limiting, correlation request IDs, and centralized error handling.
- Added non-destructive backend health endpoints: `GET /api`, `GET /api/health`, and `GET /api/health/ready`.
- Created React + Vite + Tailwind CSS v4 frontend foundation (`frontend/src/`) with `i18next` EN/AR translations and automatic LTR/RTL layout switching (`Plus Jakarta Sans` / `Cormorant Garamond` + `Cairo` / `Tajawal`).
- Implemented centralized `apiClient`, persistent `CartContext`, `LanguageContext`, `ErrorBoundary`, `StoreLayout`, `HomePage` live API health check, `AboutPage`, `PrivacyPolicyPage`, `RefundPolicyPage`, `TermsPage`, `ContactPage`, and `/admin` foundational placeholder route.
- Added `.gitignore`, `.env.example` templates, `PROJECT_SPEC.md`, `README.md`, `IMPLEMENTATION_STATUS.md`, and `database/documentation/DATABASE_AUDIT_AND_SCHEMA.md`.

## [0.1.0] - 2026-12-26 — Phase 1: Audit & Architecture Plan
### Added
- Audited workspace contents and `backend/u536544745_arzaccessories.sql` structure-only export.
- Identified broken `orders_with_items_json` view, `order_items` collation mismatch (`utf8mb4_general_ci`) and missing FK constraint, `orders.payment_method` `'whish'` enum value, and `product_images` coupling to `variant_id`.
- Produced ER diagrams, non-destructive extension plan, migration risk matrix, and 10-phase roadmap.
