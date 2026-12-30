# Database Audit, Schema Architecture & Pre-Phase 3 Checklist

**Source Inspected:** `backend/u536544745_arzaccessories.sql`
**Dump Metadata:** phpMyAdmin `5.2.2` • MariaDB `12.3.4-MariaDB-log` • Database `u536544745_arzaccessories` • Generated `Dec 26, 2026` (Structure-only DDL export; zero `INSERT` rows).

> **Safety Policy:** Do NOT execute any DDL or DML migrations against the production database until read-only verification queries are reviewed and staging testing is complete.

---

## 1. Existing Objects Observed

| Object | Type | Engine / Collation | Columns | Keys & Foreign Keys | Observed Risks / Gaps |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `categories` | Table | `InnoDB` / `utf8mb4_unicode_ci` | `id`, `name`, `slug` | PK `(id)`, UNIQUE `(slug)` | Lacks `parent_id`, Arabic fields, image, order, `is_active`, SEO metadata |
| `products` | Table | `InnoDB` / `utf8mb4_unicode_ci` | `id`, `type`, `category_id`, `name`, `description`, `price`, `master_image`, `created_at`, `updated_at` | PK `(id)`, FK `category_id -> categories(id)` | `type` locked to `enum('simple','case')`; lacks `slug`, Arabic text, `cost_price`, `original_price`, `sku`, `stock_quantity`, status flags |
| `product_variants` | Table | `InnoDB` / `utf8mb4_unicode_ci` | `id`, `product_id`, `model`, `price` | PK `(id)`, FK `product_id -> products(id) ON DELETE CASCADE` | `model` is raw `varchar(100)`; lacks generic attributes, color, `sku`, `stock_quantity`, `cost_price` |
| `product_images` | Table | `InnoDB` / `utf8mb4_unicode_ci` | `id`, `variant_id`, `color`, `image` | PK `(id)`, UNIQUE `(variant_id, color)`, FK `variant_id -> product_variants(id) ON DELETE CASCADE` | `variant_id` is `NOT NULL` (simple products cannot have gallery images); `UNIQUE(variant_id, color)` limits to 1 image per color |
| `orders` | Table | `InnoDB` / `utf8mb4_unicode_ci` | `id`, `firstname`, `secondname`, `phone`, `location`, `payment_method`, `cart_items`, `total_quantity`, `total_price`, `created_at` | PK `(id)`, indexes on `phone`, `created_at` | `payment_method` is `enum('cash','whish')`; lacks order number, status, tracking token, fees/discounts, customer link, notes |
| `order_items` | Table | `InnoDB` / **`utf8mb4_general_ci`** | `id`, `order_id`, `product_name`, `model`, `color`, `quantity`, `unit_price` | PK `(id)`, KEY `fk_order_items_order(order_id)` (**NO FK constraint**) | Collation mismatch with all other tables; missing FK constraint; missing `product_id`, `variant_id`, `cost_price` snapshot |
| `orders_with_items_json` | **View** | — | Joins `orders` & `order_items` | `DEFINER='u536544745_mahereid'@'127.0.0.1'` | **Broken view:** selects nonexistent `orders` columns (`first_name`, `last_name`, `address`, `total_items`, `total_amount`, `updated_at`, `colors_json`) |

---

## 2. Target Schema Overview

### Non-Destructive Extensions to Existing Tables
1. `categories`: add `parent_id`, `name_ar`, `description`, `description_ar`, `image`, `display_order`, `is_active`, `seo_title`, `seo_title_ar`, `seo_description`, `seo_description_ar`, `created_at`, `updated_at`.
2. `products`: widen `type` to `varchar(50)` (preserving `'simple'` and `'case'`), add `slug`, `subcategory_id`, `original_price`, `cost_price`, `sku`, `stock_quantity`, `manage_stock`, `is_customizable`, `is_featured`, `is_best_seller`, `is_new_arrival`, `is_active`, `deleted_at`.
3. `product_variants`: keep `model` and `price`, add `sku`, `color`, `iphone_model_id`, `original_price`, `cost_price`, `stock_quantity`, `manage_stock`, `is_active`, `display_order`, `created_at`, `updated_at`.
4. `product_images`: add `product_id` (backfilled from `product_variants`), allow `variant_id` nullable, add `is_main`, `sort_order`, `alt_text`, `created_at`, and drop the restrictive `uniq_variant_color` constraint in favor of a non-unique index.
5. `orders`: retain all existing columns (`firstname`, `secondname`, `location`, `cart_items`, `total_quantity`, `total_price`, `payment_method`), add `order_number`, `tracking_token`, `customer_id`, `status`, `payment_status`, `city`, `subtotal`, `discount_amount`, `delivery_fee`, `coupon_id`, `coupon_code`, `customer_notes`, `admin_notes`, `stock_state`, `updated_at`, and status timestamps.
6. `order_items`: standardize collation to `utf8mb4_unicode_ci`, verify orphan rows before adding FK to `orders(id)`, and add `product_id`, `variant_id`, `sku`, `cost_price`, `line_total`, `attributes_json`, `customization_notes`, `customization_image`.

### New Tables Planned for Phase 3
- `product_translations` (EN/AR product names, descriptions, SEO)
- `iphone_models` (database-driven X through 18 Pro Max, excluding regular iPhone 18) & `product_iphone_models`
- `attributes`, `attribute_values`, `product_variant_attribute_values`
- `collections` & `collection_products`
- `inventory_movements`
- `customers`, `customer_addresses`, `password_reset_tokens`
- `admin_users`, `admin_roles`, `admin_permissions`, `admin_role_permissions`
- `order_status_history`, `payment_records`
- `coupons`, `coupon_redemptions`, `promotions`
- `product_reviews`
- `store_settings`, `hero_slides`
- `contact_messages`, `newsletter_subscribers`, `audit_logs`

---

## 3. Read-Only Pre-Phase 3 Verification Queries (Run in phpMyAdmin Before Writing Final Migrations)

Before Phase 3 migrations are finalized, inspect the live data shape safely using read-only `SELECT` queries:

```sql
-- 1. Check row counts across existing tables
SELECT 'categories' AS tbl, COUNT(*) AS row_count FROM categories
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'product_variants', COUNT(*) FROM product_variants
UNION ALL SELECT 'product_images', COUNT(*) FROM product_images
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items;

-- 2. Inspect image path formats and product types
SELECT id, type, master_image FROM products LIMIT 10;
SELECT id, variant_id, color, image FROM product_images LIMIT 10;

-- 3. Inspect distinct variant models (to map cleanly to iphone_models)
SELECT DISTINCT model FROM product_variants ORDER BY model;

-- 4. Check for orphan order_items rows before adding FK
SELECT COUNT(*) AS orphan_order_items
FROM order_items oi
LEFT JOIN orders o ON o.id = oi.order_id
WHERE o.id IS NULL;

-- 5. Check whether historical orders store items in order_items, orders.cart_items, or both
SELECT
  COUNT(*) AS total_orders,
  SUM(CASE WHEN EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id) THEN 1 ELSE 0 END) AS orders_with_relational_items,
  SUM(CASE WHEN JSON_VALID(o.cart_items) THEN 1 ELSE 0 END) AS orders_with_valid_cart_json
FROM orders o;
```
