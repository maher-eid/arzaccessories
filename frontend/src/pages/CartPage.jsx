import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { CartLine } from '../components/cart/CartLine';
import { useCart } from '../hooks/useCart';
import { useFreshCart } from '../hooks/useFreshCart';
import { useLanguage } from '../hooks/useLanguage';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { formatCurrency } from '../utils/formatters';
import { useStoreConfig } from '../hooks/useStoreConfig';

export function CartPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { storeConfig } = useStoreConfig();
  const { items, subtotal, updateQuantity, removeItem } = useCart();
  const { lines, loading, blocked, refresh } = useFreshCart();

  useDocumentMeta({ title: t('cart.title'), description: t('cart.subtitle') });

  if (items.length === 0) {
    return (
      <section className="store-container py-14 text-center sm:py-20">
        <div className="mx-auto grid h-16 w-16 place-items-center border border-border text-bronze"><ShoppingBag size={24} strokeWidth={1.4} /></div>
        <p className="store-eyebrow mt-6">{t('cart.title')}</p>
        <h1 className="mt-3 font-display text-4xl font-medium">{t('cart.emptyTitle')}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-ink-muted">{t('cart.emptyBody')}</p>
        <Link to="/shop" className="store-button-primary mt-7">
          {t('shop.title')}
          <ArrowRight size={15} />
        </Link>
      </section>
    );
  }

  return (
    <section className="store-container pb-20 pt-10 sm:pt-14">
      <header className="mb-9 border-b border-border pb-7">
        <p className="store-eyebrow">{t('brand.name')}</p>
        <h1 className="mt-3 font-display text-4xl font-medium sm:text-5xl">{t('cart.title')}</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-ink-muted">{t('cart.subtitle')}</p>
      </header>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-3 flex items-center justify-between gap-4 text-[9px] font-semibold uppercase tracking-[.14em] text-ink-muted">
            <span>{t('cart.productsColumn')}</span>
            <span>{t('cart.totalColumn')}</span>
          </div>
          <div className="space-y-4">
            {items.map((item) => (
              <CartLine
                key={item.key}
                item={item}
                line={lines[item.key]}
                loading={loading}
                onQuantityChange={updateQuantity}
                onRemove={removeItem}
              />
            ))}
          </div>
          <button type="button" onClick={refresh} className="mt-5 text-[10px] font-semibold uppercase tracking-[.12em] text-cedar underline underline-offset-4">
            {t('cart.refreshAvailability')}
          </button>
        </div>
        <aside className="h-fit rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-xs sm:p-6">
          <p className="store-eyebrow">{t('cart.summary')}</p>
          <h2 className="mt-2 font-display text-2xl font-medium">{t('cart.summaryTitle')}</h2>
          <div className="mt-6 flex justify-between gap-3 border-y border-border py-4 text-sm">
            <span className="text-ink-muted">{t('cart.estimatedSubtotal')}</span>
            <span className="font-semibold">{formatCurrency(subtotal, storeConfig.currency, language)}</span>
          </div>
          <p className="py-4 text-xs leading-relaxed text-ink-muted">{t('cart.serverValidation')}</p>
          <Link
            to="/checkout"
            aria-disabled={loading || blocked}
            onClick={(event) => {
              if (loading || blocked) event.preventDefault();
            }}
            className={`store-button-primary w-full ${loading || blocked ? 'pointer-events-none opacity-50' : ''}`}
          >
            {t('cart.checkout')}<ArrowRight size={15} />
          </Link>
        </aside>
      </div>
    </section>
  );
}
