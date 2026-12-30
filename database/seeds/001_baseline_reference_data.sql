-- ============================================================================
-- Reference Seed Data (Idempotent, Non-Destructive, Zero Hardcoded Passwords)
-- Purpose: Ensures fresh databases contain required languages, RBAC roles/
--          permissions, iPhone models (X through 18 Pro Max, excluding iPhone 18),
--          and default store settings.
-- ============================================================================

INSERT IGNORE INTO `languages` (`code`, `name`, `native_name`, `is_default`, `is_active`) VALUES
  ('en', 'English', 'English', 1, 1),
  ('ar', 'Arabic', 'العربية', 0, 1);

INSERT IGNORE INTO `admin_roles` (`role_key`, `role_name`, `description`) VALUES
  ('super_admin', 'Super Admin', 'Full access to all administration features'),
  ('administrator', 'Administrator', 'General store administration'),
  ('inventory_manager', 'Inventory Manager', 'Manage products and inventory'),
  ('order_manager', 'Order Manager', 'Manage orders and customer service');

INSERT IGNORE INTO `admin_permissions` (`permission_key`, `description`) VALUES
  ('dashboard.view', 'View dashboard'),
  ('products.view', 'View products'),
  ('products.manage', 'Create and edit products'),
  ('inventory.view', 'View inventory'),
  ('inventory.manage', 'Adjust stock and inventory'),
  ('orders.view', 'View orders'),
  ('orders.manage', 'Manage orders and statuses'),
  ('customers.view', 'View customer records'),
  ('customers.manage', 'Manage customer records'),
  ('analytics.view', 'View analytics and financial reports'),
  ('promotions.manage', 'Create and manage coupons and promotions'),
  ('settings.manage', 'Manage store settings'),
  ('admins.manage', 'Manage admin users and permissions');

-- Map super_admin to all 12 permissions
INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `admin_roles` r
CROSS JOIN `admin_permissions` p
WHERE r.`role_key` = 'super_admin';

-- Map administrator
INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `admin_roles` r
JOIN `admin_permissions` p ON p.`permission_key` IN (
  'dashboard.view', 'products.view', 'products.manage',
  'inventory.view', 'inventory.manage', 'orders.view', 'orders.manage',
  'customers.view', 'customers.manage', 'promotions.manage'
)
WHERE r.`role_key` = 'administrator';

-- Map inventory_manager
INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `admin_roles` r
JOIN `admin_permissions` p ON p.`permission_key` IN (
  'dashboard.view', 'products.view', 'products.manage', 'inventory.view', 'inventory.manage'
)
WHERE r.`role_key` = 'inventory_manager';

-- Map order_manager
INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `admin_roles` r
JOIN `admin_permissions` p ON p.`permission_key` IN (
  'dashboard.view', 'orders.view', 'orders.manage', 'customers.view'
)
WHERE r.`role_key` = 'order_manager';

-- iPhone models (X through 18 Pro Max; intentionally excludes regular iPhone 18)
INSERT IGNORE INTO `iphone_models` (`generation`, `model_name`, `slug`, `sort_order`, `is_active`) VALUES
  (10, 'iPhone X', 'iphone-x', 10, 1),
  (10, 'iPhone XS', 'iphone-xs', 20, 1),
  (10, 'iPhone XS Max', 'iphone-xs-max', 30, 1),
  (11, 'iPhone 11', 'iphone-11', 10, 1),
  (11, 'iPhone 11 Pro', 'iphone-11-pro', 20, 1),
  (11, 'iPhone 11 Pro Max', 'iphone-11-pro-max', 30, 1),
  (12, 'iPhone 12', 'iphone-12', 10, 1),
  (12, 'iPhone 12 Mini', 'iphone-12-mini', 20, 1),
  (12, 'iPhone 12 Pro', 'iphone-12-pro', 30, 1),
  (12, 'iPhone 12 Pro Max', 'iphone-12-pro-max', 40, 1),
  (13, 'iPhone 13', 'iphone-13', 10, 1),
  (13, 'iPhone 13 Mini', 'iphone-13-mini', 20, 1),
  (13, 'iPhone 13 Pro', 'iphone-13-pro', 30, 1),
  (13, 'iPhone 13 Pro Max', 'iphone-13-pro-max', 40, 1),
  (14, 'iPhone 14', 'iphone-14', 10, 1),
  (14, 'iPhone 14 Plus', 'iphone-14-plus', 20, 1),
  (14, 'iPhone 14 Pro', 'iphone-14-pro', 30, 1),
  (14, 'iPhone 14 Pro Max', 'iphone-14-pro-max', 40, 1),
  (15, 'iPhone 15', 'iphone-15', 10, 1),
  (15, 'iPhone 15 Plus', 'iphone-15-plus', 20, 1),
  (15, 'iPhone 15 Pro', 'iphone-15-pro', 30, 1),
  (15, 'iPhone 15 Pro Max', 'iphone-15-pro-max', 40, 1),
  (16, 'iPhone 16', 'iphone-16', 10, 1),
  (16, 'iPhone 16 Plus', 'iphone-16-plus', 20, 1),
  (16, 'iPhone 16 Pro', 'iphone-16-pro', 30, 1),
  (16, 'iPhone 16 Pro Max', 'iphone-16-pro-max', 40, 1),
  (17, 'iPhone 17', 'iphone-17', 10, 1),
  (17, 'iPhone 17 Pro', 'iphone-17-pro', 20, 1),
  (17, 'iPhone 17 Pro Max', 'iphone-17-pro-max', 30, 1),
  (18, 'iPhone 18 Pro', 'iphone-18-pro', 20, 1),
  (18, 'iPhone 18 Pro Max', 'iphone-18-pro-max', 30, 1);

INSERT IGNORE INTO `store_settings` (`setting_key`, `setting_value`, `value_type`, `is_public`) VALUES
  ('store_name', 'Arz Accessories', 'string', 1),
  ('default_language', 'en', 'string', 1),
  ('currency', 'USD', 'string', 1),
  ('country', 'Lebanon', 'string', 1),
  ('whatsapp_number', '+96176545166', 'string', 1),
  ('stock_badge_threshold', '3', 'number', 1),
  ('stock_badge_rule', 'greater_than_threshold', 'string', 1),
  ('checkout_guest_enabled', 'true', 'boolean', 1),
  ('payment_cod_enabled', 'true', 'boolean', 1),
  ('payment_whish_manual_enabled', 'false', 'boolean', 1),
  ('default_delivery_fee', '0.00', 'number', 1),
  ('free_shipping_threshold', '0', 'number', 1),
  ('low_stock_alert_threshold', '3', 'number', 0),
  ('stock_reservation_policy', 'deduct_on_order', 'string', 0);

-- Standard bilingual product attributes (ensures translations exist even on fresh DBs
-- where migrations ran before the languages seed)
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
