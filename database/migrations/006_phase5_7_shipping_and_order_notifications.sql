-- Phase 5.7: configurable delivery areas and durable new-order notifications.
-- Adds only new tables; existing orders retain their persisted shipping_fee and address snapshot.
CREATE TABLE IF NOT EXISTS `shipping_settings` (
  `id` tinyint(3) unsigned NOT NULL,
  `default_fee` decimal(12,2) NOT NULL DEFAULT 4.00,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_shipping_default_fee_nonnegative` CHECK (`default_fee` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `shipping_settings` (`id`, `default_fee`) VALUES (1, 4.00);

CREATE TABLE IF NOT EXISTS `delivery_areas` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `area_key` varchar(160) NOT NULL,
  `area_name` varchar(160) NOT NULL,
  `city_name` varchar(120) DEFAULT NULL,
  `shipping_fee` decimal(12,2) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_delivery_areas_key` (`area_key`),
  KEY `idx_delivery_areas_active_order` (`is_active`,`sort_order`,`area_name`),
  CONSTRAINT `chk_delivery_area_fee_nonnegative` CHECK (`shipping_fee` IS NULL OR `shipping_fee` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `delivery_areas` (`area_key`, `area_name`, `shipping_fee`, `is_active`, `sort_order`) VALUES
  ('baddawi', 'Baddawi', NULL, 1, 0),
  ('deir-ammar', 'Deir Ammar', NULL, 1, 1),
  ('minieh', 'Minieh', NULL, 1, 2),
  ('bhanine', 'Bhanine', NULL, 1, 3);

CREATE TABLE IF NOT EXISTS `order_notification_outbox` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint(20) unsigned NOT NULL,
  `payload_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload_json`)),
  `status` enum('pending','sending','sent','failed') NOT NULL DEFAULT 'pending',
  `attempts` int(10) unsigned NOT NULL DEFAULT 0,
  `available_at` datetime NOT NULL DEFAULT current_timestamp(),
  `locked_at` datetime DEFAULT NULL,
  `sent_at` datetime DEFAULT NULL,
  `last_error_code` varchar(80) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_order_notification_order` (`order_id`),
  KEY `idx_order_notification_due` (`status`,`available_at`,`locked_at`),
  CONSTRAINT `fk_order_notification_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
