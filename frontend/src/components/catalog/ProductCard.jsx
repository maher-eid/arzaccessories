import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ColorSwatches } from './ColorSwatches';
import { useCart } from '../../hooks/useCart';
import { useLanguage } from '../../hooks/useLanguage';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { formatCurrency } from '../../utils/formatters';
import { getProductColorSwatches } from '../../utils/productColors';
import { API_ORIGIN } from '../../utils/apiBase';
import { resolveImageUrl } from '../../utils/imageUrl';

export function ProductCard({ product }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { storeConfig } = useStoreConfig();
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const [selectedSwatchId, setSelectedSwatchId] = useState(null);

  const colorSwatches = useMemo(
    () => getProductColorSwatches(product, language),
    [product, language]
  );
  const activeSwatch = useMemo(
    () => colorSwatches.find((swatch) => Number(swatch.variantId) === Number(selectedSwatchId)) || null,
    [colorSwatches, selectedSwatchId]
  );

  const displayImage = activeSwatch?.imagePath || product.mainImage;
  const secondaryImage = activeSwatch
    ? product.images?.find(
        (image) => image.isSecondary && Number(image.variantId) === Number(activeSwatch.variantId)
      )?.imagePath
    : product.secondaryImage;
  const displayPrice = activeSwatch ? activeSwatch.price : Number(product.price);
  const displayOriginalPrice = activeSwatch ? activeSwatch.originalPrice : product.originalPrice;
  const stockBadge = activeSwatch
    ? (activeSwatch.available ? activeSwatch.variant?.stock?.badge : 'out_of_stock')
    : product.stock?.badge;
  const hasDiscount = Number(displayOriginalPrice) > Number(displayPrice);
  const needsSelection = product.hasVariants || (product.compatibleIphoneModels?.length || 0) > 0;
  const available = !product.trackInventory || product.allowBackorder || Number(product.stockQuantity) > 0;
  const productUrl = activeSwatch
    ? `/products/${encodeURIComponent(product.slug)}?variant=${encodeURIComponent(activeSwatch.variantId)}`
    : `/products/${encodeURIComponent(product.slug)}`;

  function quickAdd() {
    if (needsSelection || !available) return;
    const addedToCart = addItem({
      key: `${product.id}::`,
      productId: product.id,
      slug: product.slug,
      productName: product.name,
      variantId: null,
      variantName: null,
      iphoneModelId: null,
      iphoneModelName: null,
      imagePath: product.mainImage || null,
      unitPrice: Number(product.price),
      stockQuantity: Number(product.stockQuantity ?? 0),
      trackInventory: Boolean(product.trackInventory),
      allowBackorder: Boolean(product.allowBackorder),
      quantity: 1,
    });
    if (addedToCart) setAdded(true);
  }

  return (
    <article className="group min-w-0">
      <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-border/60 bg-white transition-all duration-300 group-hover:border-navy/25 group-hover:shadow-card">
        <Link
          to={productUrl}
          className="relative block aspect-square overflow-hidden sm:aspect-[4/5]"
          aria-label={`${product.name} — ${formatCurrency(displayPrice, storeConfig.currency, language)}`}
        >
          {displayImage ? (
            <img
              src={resolveImageUrl(displayImage, API_ORIGIN)}
              alt={activeSwatch ? `${product.name} — ${activeSwatch.name}` : product.name}
              loading="lazy"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="product-card-image-primary h-full w-full object-contain transition-opacity duration-300 ease-out"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] bg-surface-muted px-4 text-center">
              <span className="font-display text-4xl text-navy/30" aria-hidden="true">A</span>
              <span className="text-[9px] font-medium uppercase tracking-[.15em] text-ink-muted">{t('products.noImage')}</span>
            </div>
          )}
          {secondaryImage && displayImage && (
            <img
              src={resolveImageUrl(secondaryImage, API_ORIGIN)}
              alt=""
              aria-hidden="true"
              loading="lazy"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="product-card-image-secondary pointer-events-none absolute inset-0 h-full w-full object-contain opacity-0 transition-opacity duration-300 ease-out"
            />
          )}
        </Link>

        <div className="absolute start-3 top-3 flex max-w-[calc(100%-24px)] flex-wrap gap-1.5">
          {hasDiscount && (
            <span className="rounded-full bg-clay px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.1em] text-white shadow-xs">
              {t('products.sale')}
            </span>
          )}
          {!hasDiscount && product.isNewArrival && (
            <span className="rounded-full bg-surface/95 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.1em] text-ink shadow-xs">
              {t('products.new')}
            </span>
          )}
          {stockBadge === 'out_of_stock' && (
            <span className="rounded-full bg-ink/90 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.1em] text-white shadow-xs">
              {t('products.outOfStock')}
            </span>
          )}
        </div>

      </div>

      <div className="pt-3 sm:pt-4">
        {needsSelection ? (
          <Link
            to={productUrl}
            className="mb-3 flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-navy/25 bg-white px-3 text-center text-[10px] font-semibold uppercase tracking-[.1em] text-navy transition-colors hover:bg-navy hover:text-white"
          >
            {t('products.chooseOptions')}<ArrowUpRight size={14} />
          </Link>
        ) : (
          <button
            type="button"
            onClick={quickAdd}
            disabled={!available}
            className="mb-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-navy px-3 text-[10px] font-semibold uppercase tracking-[.1em] text-white transition-colors hover:bg-navy-hover disabled:bg-ink/70"
            aria-label={available ? t('products.quickAddFor', { name: product.name }) : t('products.outOfStock')}
          >
            {!available ? t('products.outOfStock') : added ? <><Check size={14} />{t('products.added')}</> : <><ShoppingBag size={14} />{t('products.quickAdd')}</>}
          </button>
        )}
        {product.category?.name && (
          <p className="mb-1.5 truncate text-[10px] font-medium uppercase tracking-[.16em] text-ink-muted">
            {product.category.name}
          </p>
        )}
        <Link to={productUrl} className="block">
          <h2 className="line-clamp-2 min-h-[2.7em] font-display text-xl font-medium leading-tight text-ink transition-colors group-hover:text-navy sm:text-2xl">
            {product.name}
          </h2>
        </Link>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p className={`text-sm font-semibold tracking-[.04em] sm:text-base ${hasDiscount ? 'text-clay' : 'text-ink'}`}>
            {formatCurrency(displayPrice, storeConfig.currency, language)}
          </p>
          {hasDiscount && (
            <p className="text-[11px] text-ink-muted line-through">
              {formatCurrency(displayOriginalPrice, storeConfig.currency, language)}
            </p>
          )}
        </div>
        {colorSwatches.length > 0 && (
          <ColorSwatches
            swatches={colorSwatches}
            selectedVariantId={activeSwatch?.variantId ?? null}
            onSelect={(swatch) => setSelectedSwatchId(swatch.variantId)}
            maxVisible={5}
            moreTo={`/products/${encodeURIComponent(product.slug)}`}
            size="sm"
            groupLabel={t('products.colorsFor', { name: product.name })}
            className="mt-3"
          />
        )}
        {added && <p role="status" className="sr-only">{t('products.addedToCart', { name: product.name })}</p>}
      </div>
    </article>
  );
}
