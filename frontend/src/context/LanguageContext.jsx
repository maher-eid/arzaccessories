import { createContext, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const { i18n } = useTranslation();
  const language = i18n.language === 'ar' ? 'ar' : 'en';
  const isRtl = language === 'ar';

  const setLanguage = useCallback(
    (nextLang) => {
      const normalized = nextLang === 'ar' ? 'ar' : 'en';
      if (normalized !== language) {
        i18n.changeLanguage(normalized);
      }
    },
    [i18n, language]
  );

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'ar' : 'en');
  }, [language, setLanguage]);

  const value = useMemo(
    () => ({
      language,
      isRtl,
      direction: isRtl ? 'rtl' : 'ltr',
      setLanguage,
      toggleLanguage,
    }),
    [language, isRtl, setLanguage, toggleLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
