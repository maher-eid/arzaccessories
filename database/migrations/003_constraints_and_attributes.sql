-- ============================================================================
-- Migration 003: Inventory Integrity Constraints & Default Product Attributes
-- Target Database: arz_accessories_v2 (MariaDB 10.4+ / 12.x)
-- Purpose: Database-level non-negative stock guards and bilingual default
--          product variant attributes (Color, Size, Material, Model).
-- ============================================================================

ALTER TABLE `products`
  ADD CONSTRAINT IF NOT EXISTS `chk_products_stock_non_negative`
  CHECK (`stock_quantity` >= 0 OR `allow_backorder` = 1);

ALTER TABLE `product_variants`
  ADD CONSTRAINT IF NOT EXISTS `chk_variants_stock_non_negative`
  CHECK (`stock_quantity` >= 0);

ALTER TABLE `order_items`
  ADD CONSTRAINT IF NOT EXISTS `chk_order_items_qty_positive`
  CHECK (`quantity` > 0);

-- Standard bilingual product attributes (idempotent)
INSERT IGNORE INTO `product_attributes` (`code`, `display_type`, `is_active`) VALUES
  ('color', 'color', 1),
  ('size', 'text', 1),
  ('material', 'text', 1),
  ('model', 'text', 1);

INSERT IGNORE INTO `product_attribute_translations` (`attribute_id`, `language_code`, `name`)
SELECT `id`, 'en',
  CASE `code`
    WHEN 'color' THEN 'Color'
    WHEN 'size' THEN 'Size'
    WHEN 'material' THEN 'Material'
    WHEN 'model' THEN 'Model'
  END
FROM `product_attributes`
WHERE `code` IN ('color', 'size', 'material', 'model');

INSERT IGNORE INTO `product_attribute_translations` (`attribute_id`, `language_code`, `name`)
SELECT `id`, 'ar',
  CASE `code`
    WHEN 'color' THEN 'اللون'
    WHEN 'size' THEN 'المقاس'
    WHEN 'material' THEN 'المادة'
    WHEN 'model' THEN 'الموديل'
  END
FROM `product_attributes`
WHERE `code` IN ('color', 'size', 'material', 'model');
