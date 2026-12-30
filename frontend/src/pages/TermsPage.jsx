import { useTranslation } from 'react-i18next';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

export function TermsPage() {
  const { t } = useTranslation();

  useDocumentMeta({ title: `${t('terms.title')} | ${t('brand.name')}` });

  return (
    <div className="store-container pb-20 pt-10 sm:pt-14">
      <header className="max-w-3xl border-b border-border pb-8">
        <p className="store-eyebrow">{t('brand.name')}</p>
        <h1 className="mt-4 font-display text-5xl font-medium sm:text-6xl">{t('terms.title')}</h1>
      </header>
      <p className="max-w-3xl py-8 text-base leading-8 text-ink-muted sm:py-12 sm:text-lg sm:leading-9">{t('terms.body')}</p>
      <div className="max-w-3xl border-t border-border pt-5">
        <p className="text-[9px] font-semibold uppercase tracking-[.18em] text-bronze">{t('brand.tagline')}</p>
      </div>
    </div>
  );
}
