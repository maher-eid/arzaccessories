const ABSOLUTE_HTTP_URL = /^https?:\/\//i;
const NON_HTTP_URL = /^(?:blob|data):/i;

export function resolveImageUrl(value, apiOrigin = '') {
  if (typeof value !== 'string' || value.trim() === '') {
    return '';
  }

  if (
    ABSOLUTE_HTTP_URL.test(value) ||
    NON_HTTP_URL.test(value) ||
    value.startsWith('//')
  ) {
    return value;
  }

  const origin = typeof apiOrigin === 'string' ? apiOrigin.replace(/\/+$/, '') : '';
  const imagePath = value.startsWith('/') ? value : `/${value}`;
  return `${origin}${imagePath}`;
}
