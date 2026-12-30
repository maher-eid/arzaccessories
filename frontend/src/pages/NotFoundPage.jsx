import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

export function NotFoundPage() {
  const { t } = useTranslation();
  const { isRtl } = useLanguage();
  const DirectionalArrow = isRtl ? ArrowLeft : ArrowRight;

  useDocumentMeta({ title: `404 | ${t('brand.name')}` });

  return (
    <div className="store-container py-14 text-center sm:py-20">
      <p className="font-display text-[clamp(7rem,25vw,16rem)] font-medium leading-[.75] tracking-tight text-cedar/10" aria-hidden="true">404</p>
      <p className="store-eyebrow mt-8">{t('brand.name')}</p>
      <h1 className="mt-3 font-display text-4xl font-medium text-ink sm:text-5xl">
        {t('errors.notFoundTitle')}
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-ink-muted">{t('errors.notFoundBody')}</p>
      <Link to="/" className="store-button-primary mt-7">{t('errors.backHome')}<DirectionalArrow size={15} /></Link>
    </div>
  );
}
