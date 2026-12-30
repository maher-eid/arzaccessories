import { useTranslation } from 'react-i18next';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

export function AboutPage() {
  const { t } = useTranslation();

  useDocumentMeta({
    title: t('about.metaTitle'),
    description: t('about.metaDescription'),
  });

  const storyParagraphs = t('about.storyParagraphs', { returnObjects: true });
  const pillars = t('about.pillars', { returnObjects: true });

  return (
    <div className="store-container pb-20 pt-10 sm:pt-14">
      <header className="grid gap-8 border-b border-border pb-10 md:grid-cols-[.8fr_1.2fr] md:items-end md:pb-14">
        <div>
          <p className="store-eyebrow">{t('about.eyebrow')}</p>
          <h1 className="mt-4 max-w-xl font-display text-5xl font-medium leading-[.98] sm:text-6xl">{t('about.title')}</h1>
        </div>
        <div className="max-w-2xl space-y-4 text-sm leading-7 text-ink-muted sm:text-base sm:leading-8">
          <p>{t('about.intro1')}</p>
          <p>{t('about.intro2')}</p>
        </div>
      </header>

      <section className="grid gap-8 py-10 sm:py-12 lg:grid-cols-[.75fr_1.25fr] lg:gap-12">
        <div>
          <p className="store-eyebrow">{t('brand.tagline')}</p>
          <h2 className="mt-3 font-display text-3xl font-medium sm:text-4xl">{t('about.storyTitle')}</h2>
        </div>
        <div className="space-y-5 text-sm leading-7 text-ink-muted sm:text-base sm:leading-8">
          {Array.isArray(storyParagraphs) && storyParagraphs.map((paragraph, idx) => (
            <p key={idx} className={idx === 0 ? 'border-s-2 border-bronze ps-5 text-ink' : ''}>{paragraph}</p>
          ))}
        </div>
      </section>

      <section className="rounded-[var(--radius-panel)] border border-border bg-surface p-6 sm:p-10">
        <div className="mb-8">
          <p className="store-eyebrow">{t('about.eyebrow')}</p>
          <h2 className="mt-3 font-display text-3xl font-medium sm:text-4xl">{t('about.whyTitle')}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{t('about.intro3')}</p>
        </div>
        <div className="grid gap-0 border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-border sm:rtl:divide-x-reverse">
          {Array.isArray(pillars) && pillars.map((pillar, index) => (
            <article key={pillar.title} className="border-b border-border py-5 sm:border-0 sm:px-6 sm:first:ps-0 sm:last:pe-0">
              <span className="text-[9px] font-semibold tracking-[.15em] text-bronze">{String(index + 1).padStart(2, '0')}</span>
              <h3 className="mt-3 font-display text-2xl font-medium text-ink">{pillar.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{pillar.description}</p>
            </article>
          ))}
        </div>
        <p className="mt-7 max-w-3xl text-sm font-medium leading-7 text-ink">{t('about.intro4')}</p>
      </section>
    </div>
  );
}
