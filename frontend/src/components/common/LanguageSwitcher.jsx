import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';

export function LanguageSwitcher({ className = '', buttonClassName = '' }) {
  const { t } = useTranslation();
  const { language, toggleLanguage } = useLanguage();

  return (
    <span className={className}>
      <button
        type="button"
        onClick={toggleLanguage}
        aria-label={language === 'en' ? 'Switch language to Arabic' : 'التبديل إلى اللغة الإنجليزية'}
        className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 py-1.5 text-xs font-medium tracking-wide transition-colors hover:bg-surface-muted ${buttonClassName}`}
      >
        <Globe className="w-3.5 h-3.5 text-cedar" aria-hidden="true" />
        <span>{t('nav.language')}</span>
      </button>
    </span>
  );
}
