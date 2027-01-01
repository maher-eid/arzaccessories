import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatCurrency } from '../utils/formatters';

export function OrderConfirmationPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { orderNumber } = useParams();
  const { state } = useLocation();
  const confirmation = state?.confirmation;
  const safeOrderNumber = decodeURIComponent(orderNumber || '');
  const orderTotal = Number(confirmation?.total);
  const deliveryFee = Number(confirmation?.shippingFee);
  const displayedTotal = Number.isFinite(orderTotal)
    ? orderTotal - (Number.isFinite(deliveryFee) ? deliveryFee : 0)
    : confirmation?.total;

  useDocumentMeta({ title: t('confirmation.title'), description: t('confirmation.subtitle') });

  return (
    <section className="store-container py-14 sm:py-20">
      <div className="mx-auto max-w-3xl rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-xs sm:p-10">
        <div className="flex flex-col items-center border-b border-border pb-8 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full border border-cedar/25 bg-cedar/5 text-cedar"><Check size={24} strokeWidth={1.7} /></span>
          <p className="store-eyebrow mt-5">{t('confirmation.eyebrow')}</p>
          <h1 className="mt-2 font-display text-4xl font-medium sm:text-5xl">{t('confirmation.title')}</h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-ink-muted">{t('confirmation.subtitle')}</p>
        </div>
        <div className="mt-7 rounded-[var(--radius-card)] border border-border bg-canvas p-5 text-center">
          <p className="text-[9px] font-semibold uppercase tracking-[.17em] text-ink-muted">{t('confirmation.orderNumber')}</p>
          <p className="mt-2 break-all font-display text-2xl font-medium text-cedar" data-testid="order-number">{safeOrderNumber}</p>
        </div>
        {confirmation ? (
          <div className="mt-7">
            <p className="store-eyebrow mb-2">{t('cart.summary')}</p>
            <ul className="divide-y divide-border border-y border-border">
              {confirmation.items.map((item, index) => (
                <li key={`${item.productName}-${index}`} className="flex justify-between gap-4 py-4 text-sm">
                  <span className="min-w-0">
                    <span className="block font-medium">{item.productName}</span>
                    {item.color?.hex ? (
                      <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                        <span
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                          style={{ backgroundColor: item.color.hex }}
                          aria-hidden="true"
                        />
                        <span>{language === 'ar' ? (item.color.nameAr || item.color.name) : item.color.name}</span>
                      </span>
                    ) : (
                      item.variantName && <span className="mt-1 block text-xs text-ink-muted">{item.variantName}</span>
                    )}
                    <span className="mt-1 block text-xs text-ink-muted">× {item.quantity}</span>
                  </span>
                  <span className="shrink-0">{formatCurrency(item.lineTotal, confirmation.currency, language)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-3 border-b border-border py-5 text-sm">
              {confirmation.subtotal != null && <div className="flex justify-between gap-3"><span className="text-ink-muted">{t('cart.estimatedSubtotal')}</span><span>{formatCurrency(confirmation.subtotal, confirmation.currency, language)}</span></div>}
              <div className="flex justify-between gap-3 border-t border-border pt-3 font-semibold">
                <span>{t('confirmation.currentTotal')}</span>
                <span data-testid="order-total">{formatCurrency(displayedTotal, confirmation.currency, language)}</span>
              </div>
            </div>
            <p className="mt-4 rounded-[var(--radius-control)] border border-border bg-canvas p-3 text-sm font-bold leading-6 text-ink">{t('checkout.shippingCalculatedNote')}</p>
            <p className="mt-4 text-xs text-ink-muted">{t('confirmation.paymentMethod')}: {confirmation.paymentMethodLabel}</p>
          </div>
        ) : (
          <p className="mt-6 border-s-2 border-bronze px-4 py-3 text-sm leading-6 text-ink-muted">{t('confirmation.reloadNote')}</p>
        )}
        <div className="mt-8 flex justify-center">
          <Link to="/shop" className="store-button-primary">{t('confirmation.continueShopping')}<ArrowRight size={15} /></Link>
        </div>
      </div>
    </section>
  );
}
