import { useTranslation } from 'react-i18next';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

export function RefundPolicyPage() {
  const { t } = useTranslation();

  useDocumentMeta({ title: t('refund.metaTitle') });
  const sections = t('refund.sections', { returnObjects: true });

  return (
    <div className="store-container pb-20 pt-10 sm:pt-14">
      <header className="max-w-3xl border-b border-border pb-8">
        <p className="store-eyebrow">{t('brand.name')}</p>
        <h1 className="mt-4 font-display text-5xl font-medium sm:text-6xl">{t('refund.title')}</h1>
      </header>
      <div className="max-w-5xl divide-y divide-border border-b border-border">
        {Array.isArray(sections) && sections.map((section, index) => (
          <section key={section.heading} className="grid gap-3 py-7 sm:grid-cols-[200px_1fr] sm:gap-8 sm:py-9">
            <div>
              <p className="text-[9px] font-semibold tracking-[.15em] text-bronze">{String(index + 1).padStart(2, '0')}</p>
              <h2 className="mt-2 font-display text-2xl font-medium text-ink">{section.heading}</h2>
            </div>
            <p className="text-sm leading-7 text-ink-muted sm:pt-5">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
