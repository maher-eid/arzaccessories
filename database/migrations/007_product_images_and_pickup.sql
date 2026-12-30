-- Add optional product-card secondary imagery and explicit pickup eligibility.
-- Existing products remain pickup-disabled and existing image roles are unchanged.
ALTER TABLE `product_images`
  ADD COLUMN IF NOT EXISTS `is_secondary` tinyint(1) NOT NULL DEFAULT 0 AFTER `is_primary`;

ALTER TABLE `products`
  ADD COLUMN IF NOT EXISTS `pickup_available` tinyint(1) NOT NULL DEFAULT 0 AFTER `is_customizable`;

INSERT IGNORE INTO `store_settings` (`setting_key`, `setting_value`, `value_type`, `is_public`) VALUES
  ('pickup_enabled', 'false', 'boolean', 1),
  ('pickup_location', 'Tripoli - Deir Ammar', 'string', 1),
  ('pickup_ready_time', 'Usually ready in 1 hour.', 'string', 1);
