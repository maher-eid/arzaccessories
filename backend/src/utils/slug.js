/**
 * Converts arbitrary input into an SEO-friendly lowercase ASCII slug.
 */
export function slugify(value, fallback = 'item') {
  const normalized = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200);

  return normalized || fallback;
}

/**
 * Ensures a slug is unique in a given table by appending a numeric suffix if needed.
 */
export async function ensureUniqueSlug(executor, table, baseSlug, excludeId = null) {
  const cleanBase = slugify(baseSlug);
  let candidate = cleanBase;
  let counter = 1;

  while (true) {
    const sql = excludeId
      ? `SELECT id FROM \`${table}\` WHERE slug = ? AND id <> ? LIMIT 1`
      : `SELECT id FROM \`${table}\` WHERE slug = ? LIMIT 1`;
    const params = excludeId ? [candidate, excludeId] : [candidate];
    const [rows] = await executor.execute(sql, params);
    if (rows.length === 0) {
      return candidate;
    }
    counter += 1;
    const suffix = `-${counter}`;
    candidate = `${cleanBase.slice(0, 200 - suffix.length)}${suffix}`;
  }
}
