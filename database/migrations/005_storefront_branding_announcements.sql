-- Storefront branding and editable announcement ticker defaults.
INSERT IGNORE INTO `store_settings` (`setting_key`, `setting_value`, `value_type`, `is_public`) VALUES
  ('branding_logo_desktop_path', '', 'string', 1),
  ('branding_logo_mobile_path', '', 'string', 1),
  ('branding_logo_width', '180', 'number', 1),
  ('branding_logo_height', '48', 'number', 1),
  ('announcement_messages', '[{"id":"support","text":"Customer support available","enabled":true,"sortOrder":0},{"id":"quality","text":"High quality products","enabled":true,"sortOrder":1},{"id":"secure","text":"Secure shopping experience","enabled":true,"sortOrder":2},{"id":"delivery","text":"Fast delivery across Lebanon","enabled":true,"sortOrder":3},{"id":"arrivals","text":"New arrivals every week","enabled":true,"sortOrder":4},{"id":"offers","text":"Exclusive offers","enabled":true,"sortOrder":5},{"id":"style","text":"Your style, our priority","enabled":true,"sortOrder":6}]', 'json', 1);
