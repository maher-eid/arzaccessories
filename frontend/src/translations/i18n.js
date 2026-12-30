import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enCommon from './en/common.json';
import arCommon from './ar/common.json';
import { readRawStorage, writeRawStorage } from '../utils/storage';

const STORAGE_KEY = 'arz_language';
const SUPPORTED_LANGUAGES = ['en', 'ar'];

function resolveInitialLanguage() {
  const saved = readRawStorage(STORAGE_KEY, '');
  if (SUPPORTED_LANGUAGES.includes(saved)) {
    return saved;
  }
  const envDefault = import.meta.env.VITE_DEFAULT_LANGUAGE;
  return SUPPORTED_LANGUAGES.includes(envDefault) ? envDefault : 'en';
}

export function applyDocumentLanguage(lang) {
  const normalized = lang === 'ar' ? 'ar' : 'en';
  document.documentElement.lang = normalized;
  document.documentElement.dir = normalized === 'ar' ? 'rtl' : 'ltr';
  writeRawStorage(STORAGE_KEY, normalized);
}

const initialLanguage = resolveInitialLanguage();

i18n.use(initReactI18next).init({
  resources: {
    en: { common: enCommon },
    ar: { common: arCommon },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  defaultNS: 'common',
  interpolation: {
    escapeValue: false,
  },
});

applyDocumentLanguage(initialLanguage);

i18n.on('languageChanged', (lng) => {
  applyDocumentLanguage(lng);
});

export default i18n;
