import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { useLanguage } from '../../hooks/useLanguage';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { API_ORIGIN } from '../../utils/apiBase';
import { resolveImageUrl } from '../../utils/imageUrl';

export function CartLine({ item, line, loading, onQuantityChange, onRemove, readOnly = false }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { storeConfig } = useStoreConfig();
  const productQuery = new URLSearchParams();
  if (item.variantId) productQuery.set('variant', String(item.variantId));
  if (item.iphoneModelId) productQuery.set('model', String(item.iphoneModelId));
  const queryString = productQuery.toString();
  const productUrl = item.slug
    ? `/products/${encodeURIComponent(item.slug)}${queryString ? `?${queryString}` : ''}`
    : null;

  const statusMessage = {
    unavailable: t('cart.unavailable'),
    insufficient: t('cart.insufficientStock', { count: line?.updates?.stockQuantity ?? 0 }),
    error: line?.error?.message || t('cart.validationError'),
  }[line?.status];

  return (
    <article className="flex gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-xs">
      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-[var(--radius-media)] bg-surface-muted">
        {productUrl ? (
          <Link to={productUrl} aria-label={item.productName} className="block h-full w-full">
            {item.imagePath ? (
              <img src={resolveImageUrl(item.imagePath, API_ORIGIN)} alt={item.productName} className="h-full w-full bg-white object-contain p-1" />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-ink-muted">
                {t('products.noImage')}
              </div>
            )}
          </Link>
        ) : item.imagePath ? (
          <img src={resolveImageUrl(item.imagePath, API_ORIGIN)} alt={item.productName} className="h-full w-full bg-white object-contain p-1" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-ink-muted">
            {t('products.noImage')}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-medium text-ink">
              {productUrl ? <Link to={productUrl} className="transition hover:text-navy">{item.productName}</Link> : item.productName}
            </h2>
            {item.colorHex ? (
              <p className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
                <span
                  className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: item.colorHex }}
                  aria-hidden="true"
                />
                <span>{item.colorName || item.variantName}</span>
              </p>
            ) : (
              item.variantName && <p className="text-sm text-ink-muted">{item.variantName}</p>
            )}
            {item.iphoneModelName && (
              <p className="text-sm text-ink-muted">{item.iphoneModelName}</p>
            )}
          </div>
          <p className="shrink-0 text-sm font-semibold text-cedar">
            {formatCurrency(item.unitPrice * item.quantity, storeConfig.currency, language)}
          </p>
        </div>
        <p className="text-sm text-ink-muted">
          {formatCurrency(item.unitPrice, storeConfig.currency, language)} {t('cart.each')}
        </p>
        {loading && !line && (
          <p className="text-xs text-ink-muted" role="status">{t('cart.checking')}</p>
        )}
        {statusMessage && (
          <p className="text-sm text-red-700" role="alert">{statusMessage}</p>
        )}
        {line?.status === 'available' && item.trackInventory && (
          <p className="text-xs text-ink-muted">
            {t('cart.stockRemaining', { count: item.stockQuantity })}
          </p>
        )}
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="flex items-center gap-2 text-sm">
              <span>{t('cart.quantity')}</span>
              <input
                type="number"
                min="1"
                max="100"
                value={item.quantity}
                onChange={(event) => onQuantityChange(item.key, event.target.value)}
                className="w-20 rounded-[var(--radius-control)] border border-border bg-canvas px-2.5 py-1.5"
                aria-label={t('cart.quantityFor', { name: item.productName })}
              />
            </label>
            <button
              type="button"
              onClick={() => onRemove(item.key)}
              aria-label={t('cart.removeFor', { name: item.productName })}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-control)] px-2 text-xs font-medium text-ink-muted transition hover:bg-surface-muted hover:text-clay"
            >
              <Trash2 size={14} />
              {t('cart.remove')}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
