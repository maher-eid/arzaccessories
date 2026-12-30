-- ============================================================================
-- Migration 002: Phase 3 Non-Destructive Schema Extensions
-- Target Database: arz_accessories_v2 (MariaDB 10.4+ / 12.x)
-- Purpose: Adds missing Phase 3 columns, foreign keys, indexes, idempotency
--          keys, and configurable settings without dropping or truncating data.
-- ============================================================================

-- 1. Products: explicit subcategory link + Active/Draft/Archived status + listing indexes
ALTER TABLE `products`
  ADD COLUMN IF NOT EXISTS `subcategory_id` bigint(20) unsigned DEFAULT NULL AFTER `category_id`,
  ADD COLUMN IF NOT EXISTS `status` enum('active','draft','archived') NOT NULL DEFAULT 'active' AFTER `is_active`,
  ADD INDEX IF NOT EXISTS `idx_products_subcategory` (`subcategory_id`),
  ADD INDEX IF NOT EXISTS `idx_products_status_deleted` (`status`,`deleted_at`,`created_at`),
  ADD INDEX IF NOT EXISTS `idx_products_new_arrival` (`is_active`,`is_new_arrival`),
  ADD INDEX IF NOT EXISTS `idx_products_bestseller` (`is_active`,`is_manual_bestseller`),
  ADD CONSTRAINT `fk_products_subcategory` FOREIGN KEY IF NOT EXISTS (`subcategory_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL;

UPDATE `products`
SET `status` = CASE
  WHEN `deleted_at` IS NOT NULL THEN 'archived'
  WHEN `is_active` = 1 THEN 'active'
  ELSE 'draft'
END
WHERE (`deleted_at` IS NOT NULL AND `status` <> 'archived')
   OR (`deleted_at` IS NULL AND `is_active` = 0 AND `status` = 'active');

-- 2. Product translations: localized EN/AR SEO metadata + search index
ALTER TABLE `product_translations`
  ADD COLUMN IF NOT EXISTS `meta_title` varchar(255) DEFAULT NULL AFTER `description`,
  ADD COLUMN IF NOT EXISTS `meta_description` varchar(500) DEFAULT NULL AFTER `meta_title`,
  ADD INDEX IF NOT EXISTS `idx_product_translations_lang_name` (`language_code`, `name`(120));

-- 3. Product variants: optional iPhone model relationship (kept separate from general variants)
ALTER TABLE `product_variants`
  ADD COLUMN IF NOT EXISTS `iphone_model_id` bigint(20) unsigned DEFAULT NULL AFTER `product_id`,
  ADD INDEX IF NOT EXISTS `idx_variants_iphone_model` (`iphone_model_id`),
  ADD CONSTRAINT `fk_variants_iphone_model` FOREIGN KEY IF NOT EXISTS (`iphone_model_id`) REFERENCES `iphone_models` (`id`) ON DELETE SET NULL;

-- 4. Product images: enforce FK integrity on optional variant_id
ALTER TABLE `product_images`
  ADD INDEX IF NOT EXISTS `idx_product_images_variant` (`variant_id`),
  ADD CONSTRAINT `fk_product_images_variant` FOREIGN KEY IF NOT EXISTS (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL;

-- 5. Inventory movements: idempotency key for duplicate-safe adjustments + admin FK
ALTER TABLE `inventory_movements`
  ADD COLUMN IF NOT EXISTS `idempotency_key` varchar(120) DEFAULT NULL AFTER `reason`,
  ADD UNIQUE INDEX IF NOT EXISTS `uq_inventory_idempotency_key` (`idempotency_key`),
  ADD INDEX IF NOT EXISTS `idx_inventory_variant_date` (`variant_id`,`created_at`),
  ADD INDEX IF NOT EXISTS `idx_inventory_admin` (`created_by_admin_id`),
  ADD CONSTRAINT `fk_inventory_admin` FOREIGN KEY IF NOT EXISTS (`created_by_admin_id`) REFERENCES `admin_users` (`id`) ON DELETE SET NULL;

-- 6. Orders: tracking token, submission idempotency, coupon FK, stock restoration state, lifecycle timestamps
ALTER TABLE `orders`
  ADD COLUMN IF NOT EXISTS `idempotency_key` varchar(120) DEFAULT NULL AFTER `order_number`,
  ADD COLUMN IF NOT EXISTS `request_hash` char(64) DEFAULT NULL AFTER `idempotency_key`,
  ADD COLUMN IF NOT EXISTS `tracking_token` varchar(64) DEFAULT NULL AFTER `request_hash`,
  ADD COLUMN IF NOT EXISTS `coupon_id` bigint(20) unsigned DEFAULT NULL AFTER `coupon_code`,
  ADD COLUMN IF NOT EXISTS `stock_restored` tinyint(1) NOT NULL DEFAULT 0 AFTER `stock_deducted`,
  ADD COLUMN IF NOT EXISTS `confirmed_at` datetime DEFAULT NULL AFTER `placed_at`,
  ADD COLUMN IF NOT EXISTS `shipped_at` datetime DEFAULT NULL AFTER `confirmed_at`,
  ADD COLUMN IF NOT EXISTS `delivered_at` datetime DEFAULT NULL AFTER `shipped_at`,
  ADD COLUMN IF NOT EXISTS `cancelled_at` datetime DEFAULT NULL AFTER `delivered_at`,
  ADD UNIQUE INDEX IF NOT EXISTS `uq_orders_idempotency_key` (`idempotency_key`),
  ADD UNIQUE INDEX IF NOT EXISTS `uq_orders_tracking_token` (`tracking_token`),
  ADD INDEX IF NOT EXISTS `idx_orders_coupon` (`coupon_id`),
  ADD CONSTRAINT `fk_orders_coupon` FOREIGN KEY IF NOT EXISTS (`coupon_id`) REFERENCES `coupons` (`id`) ON DELETE SET NULL;

-- 7. Order items: private admin cost price snapshot at purchase time
ALTER TABLE `order_items`
  ADD COLUMN IF NOT EXISTS `cost_price` decimal(12,2) DEFAULT NULL AFTER `unit_price`;

-- 8. Order status history: admin user FK
ALTER TABLE `order_status_history`
  ADD INDEX IF NOT EXISTS `idx_order_status_history_admin` (`changed_by_admin_id`),
  ADD CONSTRAINT `fk_order_status_history_admin` FOREIGN KEY IF NOT EXISTS (`changed_by_admin_id`) REFERENCES `admin_users` (`id`) ON DELETE SET NULL;

-- 9. Admin sessions: audit metadata and safe revocation support
ALTER TABLE `admin_sessions`
  ADD COLUMN IF NOT EXISTS `ip_address` varchar(45) DEFAULT NULL AFTER `expires_at`,
  ADD COLUMN IF NOT EXISTS `user_agent` varchar(500) DEFAULT NULL AFTER `ip_address`,
  ADD COLUMN IF NOT EXISTS `revoked_at` datetime DEFAULT NULL AFTER `user_agent`;

-- 10. Configurable store settings additions (non-destructive)
INSERT IGNORE INTO `store_settings` (`setting_key`, `setting_value`, `value_type`, `is_public`) VALUES
  ('default_delivery_fee', '0.00', 'number', 1),
  ('free_shipping_threshold', '0', 'number', 1),
  ('low_stock_alert_threshold', '3', 'number', 0),
  ('stock_reservation_policy', 'deduct_on_order', 'string', 0);
