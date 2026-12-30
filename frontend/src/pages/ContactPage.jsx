import { Mail, MessageCircle, Instagram, Facebook } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

export function ContactPage() {
  const { t } = useTranslation();

  useDocumentMeta({ title: t('contact.metaTitle') });

  return (
    <div className="store-container pb-20 pt-10 sm:pt-14">
      <header className="max-w-3xl border-b border-border pb-9 sm:pb-12">
        <p className="store-eyebrow">{t('brand.name')}</p>
        <h1 className="mt-4 font-display text-5xl font-medium sm:text-6xl">{t('contact.title')}</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-ink-muted sm:text-base sm:leading-8">{t('contact.subtitle')}</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <a
          href="mailto:accessoriesarz@gmail.com"
          className="group flex min-h-40 items-start gap-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-navy/40 hover:shadow-card sm:p-8"
        >
          <Mail className="mt-1 h-5 w-5 shrink-0 text-bronze" strokeWidth={1.5} />
          <div className="space-y-2">
            <p className="text-[9px] font-semibold uppercase tracking-[.18em] text-ink-muted">{t('contact.emailLabel')}</p>
            <p className="font-display text-2xl font-medium text-ink transition-colors group-hover:text-navy">accessoriesarz@gmail.com</p>
          </div>
        </a>

        <a
          href="https://wa.me/96176545166"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex min-h-40 items-start gap-5 rounded-[var(--radius-card)] border border-border bg-surface p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-navy/40 hover:shadow-card sm:p-8"
        >
          <MessageCircle className="mt-1 h-5 w-5 shrink-0 text-bronze" strokeWidth={1.5} />
          <div className="space-y-2">
            <p className="text-[9px] font-semibold uppercase tracking-[.18em] text-ink-muted">{t('contact.whatsappLabel')}</p>
            <p className="font-display text-2xl font-medium text-ink transition-colors group-hover:text-navy" dir="ltr">+961 76 545 166</p>
            <p className="text-xs font-medium text-navy">{t('contact.whatsappCta')}</p>
          </div>
        </a>
      </div>

      <section className="mt-12 border-t border-border pt-7 sm:mt-16">
        <div className="mb-5">
          <p className="store-eyebrow">{t('contact.socialTitle')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href="https://www.instagram.com/ArzAccessories"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-xs font-medium transition-colors hover:border-navy hover:text-navy"
          >
            <Instagram className="h-4 w-4" />
            <span>Instagram (@ArzAccessories)</span>
          </a>
          <a
            href="https://www.facebook.com/profile.php?id=61586315327150&mibextid=wwXIfr"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-xs font-medium transition-colors hover:border-navy hover:text-navy"
          >
            <Facebook className="h-4 w-4" />
            <span>Facebook</span>
          </a>
          <a
            href="https://www.tiktok.com/@arzaccessories"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-xs font-medium transition-colors hover:border-navy hover:text-navy"
          >
            <span>TikTok (@arzaccessories)</span>
          </a>
        </div>
        <p className="mt-6 border-t border-border pt-4 text-xs leading-5 text-ink-muted">{t('contact.formNote')}</p>
      </section>
    </div>
  );
}
