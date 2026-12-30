-- Reconcile databases where migration 007 was recorded before the image-role
-- column was present. Existing primary-image rows remain unchanged.
ALTER TABLE `product_images`
  ADD COLUMN IF NOT EXISTS `is_secondary` tinyint(1) NOT NULL DEFAULT 0 AFTER `is_primary`;
