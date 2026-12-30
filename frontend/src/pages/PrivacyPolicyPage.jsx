import { useTranslation } from 'react-i18next';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

export function PrivacyPolicyPage() {
  const { t } = useTranslation();

  useDocumentMeta({ title: t('privacy.metaTitle') });
  const sections = t('privacy.sections', { returnObjects: true });

  return (
    <div className="store-container pb-20 pt-10 sm:pt-14">
      <header className="max-w-3xl border-b border-border pb-8">
        <p className="store-eyebrow">{t('brand.name')}</p>
        <h1 className="mt-4 font-display text-5xl font-medium sm:text-6xl">{t('privacy.title')}</h1>
        <p className="mt-4 text-xs text-ink-muted">{t('privacy.lastUpdated')}</p>
      </header>
      <div className="grid max-w-5xl gap-px border-b border-border bg-border md:grid-cols-2">
        {Array.isArray(sections) && sections.map((section, index) => (
          <section key={section.heading} className="bg-canvas py-7 pe-5 sm:py-9 sm:pe-9">
            <p className="text-[9px] font-semibold tracking-[.15em] text-bronze">{String(index + 1).padStart(2, '0')}</p>
            <h2 className="mt-3 font-display text-2xl font-medium text-ink">{section.heading}</h2>
            <p className="mt-3 text-sm leading-7 text-ink-muted">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
