-- Phase 4: add the least-privilege permission required to manage promotions.
-- Safe to apply repeatedly; no existing data or roles are removed.
INSERT IGNORE INTO `admin_permissions` (`permission_key`, `description`)
VALUES ('promotions.manage', 'Create and manage coupons and promotions');

INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `admin_roles` r
JOIN `admin_permissions` p ON p.`permission_key` = 'promotions.manage'
WHERE r.`role_key` IN ('super_admin', 'administrator');
