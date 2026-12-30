/**
 * Normalizes requested storefront/admin language from query param or Accept-Language header.
 */
export function resolveRequestLanguage(req, fallback = 'en') {
  const queryLang = typeof req?.query?.lang === 'string' ? req.query.lang.trim().toLowerCase() : '';
  if (queryLang === 'ar' || queryLang === 'en') {
    return queryLang;
  }

  const header = typeof req?.get === 'function' ? req.get('accept-language') : '';
  if (typeof header === 'string' && header.toLowerCase().startsWith('ar')) {
    return 'ar';
  }

  return fallback;
}

/**
 * Picks the localized string for `lang` with graceful fallback to English then Arabic.
 */
export function pickTranslation(translationsByLang = {}, lang = 'en') {
  return (
    translationsByLang[lang] ||
    translationsByLang.en ||
    translationsByLang.ar ||
    Object.values(translationsByLang)[0] ||
    null
  );
}
