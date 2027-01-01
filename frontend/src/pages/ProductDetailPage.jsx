import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Minus, Plus, ShieldCheck, Store } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ColorSwatches } from '../components/catalog/ColorSwatches';
import { ProductGrid } from '../components/catalog/ProductGrid';
import { SectionHeading } from '../components/common/SectionHeading';
import { WhatsAppIcon } from '../components/common/WhatsAppIcon';
import { fetchProductBySlug, fetchProducts } from '../services/catalogService';
import { useCart } from '../hooks/useCart';
import { useLanguage } from '../hooks/useLanguage';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { useStoreConfig } from '../hooks/useStoreConfig';
import { formatCurrency } from '../utils/formatters';
import { API_ORIGIN } from '../utils/apiBase';
import { resolveImageUrl } from '../utils/imageUrl';
import {
  getProductColorSwatches,
  getVariantColor,
  getVariantImage,
} from '../utils/productColors';

export function ProductDetailPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const initialVariantParam = searchParams.get('variant');
  const initialModelParam = searchParams.get('model');
  const { t } = useTranslation();
  const { language, isRtl } = useLanguage();
  const { addItem } = useCart();
  const { storeConfig } = useStoreConfig();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [selectedModelId, setSelectedModelId] = useState('');
  const [selectedImage, setSelectedImage] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [selectionError, setSelectionError] = useState('');
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedError, setRelatedError] = useState(null);

  useDocumentMeta({
    title: product?.name || t('products.detailTitle'),
    description: product?.shortDescription || product?.description || '',
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setProduct(null);
    setSelectedVariantId('');
    setSelectedModelId('');
    setQuantity(1);
    fetchProductBySlug(slug, { signal: controller.signal, lang: language })
      .then((result) => {
        setProduct(result);
        const paramVariant = initialVariantParam
          ? (result.variants || []).find(
              (variant) => variant.isActive && String(variant.id) === String(initialVariantParam)
            )
          : null;
        if (paramVariant) {
          setSelectedVariantId(String(paramVariant.id));
          setSelectedImage(getVariantImage(result, paramVariant) || result.mainImage || result.images?.[0]?.imagePath || '');
        } else {
          setSelectedImage(result.mainImage || result.images?.[0]?.imagePath || '');
        }
        const paramModel = initialModelParam
          ? (result.compatibleIphoneModels || []).find(
              (model) => String(model.id) === String(initialModelParam)
            )
          : null;
        setSelectedModelId(String(paramModel?.id || result.compatibleIphoneModels?.[0]?.id || ''));
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug, language, initialVariantParam, initialModelParam]);

  const colorSwatches = useMemo(
    () => getProductColorSwatches(product, language),
    [product, language]
  );
  const nonColorVariants = useMemo(
    () =>
      (product?.variants || []).filter(
        (variant) => !colorSwatches.some((swatch) => Number(swatch.variantId) === Number(variant.id))
      ),
    [product, colorSwatches]
  );

  const selectedVariant = useMemo(
    () => product?.variants.find((variant) => variant.id === Number(selectedVariantId)) || null,
    [product, selectedVariantId]
  );
  const selectedColor = useMemo(
    () => getVariantColor(selectedVariant, language),
    [selectedVariant, language]
  );
  const selectedModel = product?.compatibleIphoneModels.find((model) => model.id === Number(selectedModelId));
  const currentPrice = selectedVariant?.price ?? product?.price ?? 0;
  const currentStock = selectedVariant || product;
  const isAvailable = !currentStock?.trackInventory || product?.allowBackorder || Boolean(currentStock?.stock?.inStock);
  const images = product?.images?.length
    ? product.images
    : product?.mainImage
      ? [{ id: 'main', imagePath: product.mainImage, altText: product.name }]
      : [];
  const stockLabel = !isAvailable
    ? 'outOfStock'
    : currentStock?.stock?.badge === 'low_quantity'
      ? 'lowQuantity'
      : 'inStock';
  const variantSelectionRequired = Boolean(
    (product?.hasVariants || colorSwatches.length > 0) && !selectedVariant
  );

  function selectVariant(variant) {
    if (!variant) return;
    setSelectedVariantId(String(variant.id));
    setSelectionError('');
    const variantImage = getVariantImage(product, variant);
    setSelectedImage(variantImage || product.mainImage || product.images?.[0]?.imagePath || '');
    const maxForVariant = variant.trackInventory && !product?.allowBackorder
      ? Math.max(1, Number(variant.stockQuantity) || 0)
      : 100;
    setQuantity((prev) => Math.min(prev, maxForVariant));
  }

  useEffect(() => {
    if (!product?.category?.slug) {
      setRelatedProducts([]);
      setRelatedLoading(false);
      setRelatedError(null);
      return undefined;
    }

    const controller = new AbortController();
    setRelatedLoading(true);
    setRelatedError(null);
    fetchProducts({ category: product.category.slug, page: 1, limit: 5, lang: language }, controller.signal)
      .then((result) => {
        setRelatedProducts(result.products.filter((item) => item.id !== product.id).slice(0, 4));
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setRelatedProducts([]);
          setRelatedError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRelatedLoading(false);
      });
    return () => controller.abort();
  }, [product, language]);

  function addToCart() {
    if (product.hasVariants && !selectedVariant) {
      setSelectionError(t('products.selectVariant'));
      return;
    }
    if (product.compatibleIphoneModels.length > 0 && !selectedModel) {
      setSelectionError(t('products.selectModel'));
      return;
    }
    if (!isAvailable) {
      setSelectionError(t('products.unavailable'));
      return;
    }
    setSelectionError('');

    const iphoneModelId = selectedModel?.id ?? selectedVariant?.iphoneModel?.id ?? null;
    const iphoneModelName = selectedModel?.modelName ?? selectedVariant?.iphoneModel?.modelName ?? null;
    const chosenImage = selectedVariant ? getVariantImage(product, selectedVariant) : (selectedImage || product.mainImage || null);
    const key = `${product.id}:${selectedVariant?.id || ''}:${iphoneModelId || ''}`;
    addItem({
      key,
      productId: product.id,
      slug: product.slug,
      productName: product.name,
      variantId: selectedVariant?.id ?? null,
      variantName: selectedVariant?.title || selectedColor?.name || null,
      colorName: selectedColor?.name || null,
      colorHex: selectedColor?.hex || null,
      iphoneModelId,
      iphoneModelName,
      imagePath: chosenImage,
      unitPrice: Number(currentPrice),
      stockQuantity: Number(currentStock?.stockQuantity ?? 0),
      trackInventory: Boolean(currentStock?.trackInventory),
      allowBackorder: Boolean(product.allowBackorder),
      quantity,
    });
  }

  if (loading) return <LoadingSpinner label={t('common.loading')} />;

  if (error || !product) {
    const notFound = error?.status === 404;
    return (
      <section className="store-container py-14 text-center sm:py-20">
        <p className="store-eyebrow">{t('products.detailTitle')}</p>
        <h1 className="mt-4 font-display text-4xl font-medium">{t(notFound ? 'products.notFound' : 'products.loadError')}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-ink-muted">{notFound ? t('products.notFoundBody') : error?.message}</p>
        <Link to="/shop" className="store-button-primary mt-7">{t('shop.title')}</Link>
      </section>
    );
  }

  const maxQuantity = currentStock?.trackInventory && !product.allowBackorder
    ? Math.max(1, Number(currentStock.stockQuantity) || 0)
    : 100;
  const hasDiscount = Number(selectedVariant?.originalPrice ?? product.originalPrice) > Number(currentPrice);
  const whatsappDigits = String(storeConfig.whatsappNumber || '').replace(/\D/g, '');
  const productUrl = globalThis.location?.href || '';
  const inquiryMessage = [
    'Hello Arz Accessories!',
    'I am interested in this product:',
    `Product: ${product.name}`,
    `Price: ${formatCurrency(currentPrice, storeConfig.currency, language)}`,
    `Product link: ${productUrl}`,
  ].join('\n');
  const whatsappInquiryUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(inquiryMessage)}`
    : '';

  return (
    <div className="pb-12">
      <section className="store-container pt-6 sm:pt-9">
        <nav aria-label={t('products.breadcrumb')} className="mb-7 flex flex-wrap items-center gap-2 text-[9px] font-medium uppercase tracking-[.13em] text-ink-muted">
          <Link to="/" className="transition hover:text-cedar">{t('nav.home')}</Link>
          <ChevronRight size={12} className={isRtl ? 'rotate-180' : ''} />
          <Link to="/shop" className="transition hover:text-cedar">{t('shop.title')}</Link>
          {product.category?.name && <>
            <ChevronRight size={12} className={isRtl ? 'rotate-180' : ''} />
            <span>{product.category.name}</span>
          </>}
        </nav>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(360px,.75fr)] lg:gap-10">
          <div className="grid gap-3 sm:grid-cols-[82px_minmax(0,1fr)]">
            {images.length > 1 && (
              <div className="order-2 flex gap-2 overflow-x-auto sm:order-1 sm:flex-col sm:overflow-visible">
                {images.map((image, index) => (
                  <button
                    type="button"
                    key={image.id}
                    onClick={() => setSelectedImage(image.imagePath)}
                    aria-label={image.altText || t('products.viewImage')}
                    aria-pressed={selectedImage === image.imagePath}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-control)] border transition sm:h-[82px] sm:w-[82px] ${selectedImage === image.imagePath ? 'border-navy ring-2 ring-navy/15' : 'border-border hover:border-navy/50'}`}
                  >
                    <img src={resolveImageUrl(image.imagePath, API_ORIGIN)} alt="" loading="lazy" className="h-full w-full bg-white object-contain p-1" />
                    <span className="sr-only">{t('products.imageNumber', { number: index + 1 })}</span>
                  </button>
                ))}
              </div>
            )}
            <div className={`relative order-1 aspect-square overflow-hidden rounded-[var(--radius-panel)] border border-border bg-white sm:aspect-[4/5] ${images.length > 1 ? 'sm:order-2' : 'sm:col-span-2'}`}>
              {selectedImage ? (
                <img src={resolveImageUrl(selectedImage, API_ORIGIN)} alt={product.name} fetchPriority="high" className="h-full w-full object-contain p-1 sm:p-3" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3">
                  <span className="font-display text-8xl text-navy/20" aria-hidden="true">A</span>
                  <span className="text-[9px] font-semibold uppercase tracking-[.16em] text-ink-muted">{t('products.noImage')}</span>
                </div>
              )}
              {hasDiscount && (
                <span className="absolute start-4 top-4 rounded-full bg-clay px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.12em] text-white shadow-xs">
                  {t('products.sale')}
                </span>
              )}
            </div>
          </div>

          <div className="lg:sticky lg:top-40 lg:self-start">
            <div className="border-b border-border pb-6">
              <p className="store-eyebrow">{product.category?.name || t('brand.name')}</p>
              <h1 className="mt-3 font-display text-4xl font-medium leading-[1.05] text-ink sm:text-5xl">{product.name}</h1>
              {product.shortDescription && <p className="mt-4 text-sm leading-6 text-ink-muted">{product.shortDescription}</p>}
              <div className="mt-5 flex flex-wrap items-baseline gap-3">
                <p className={`text-xl font-semibold ${hasDiscount ? 'text-clay' : 'text-ink'}`}>
                  {formatCurrency(currentPrice, storeConfig.currency, language)}
                </p>
                {hasDiscount && (
                  <p className="text-sm text-ink-muted line-through">
                    {formatCurrency(selectedVariant?.originalPrice ?? product.originalPrice, storeConfig.currency, language)}
                  </p>
                )}
              </div>
            </div>

            {product.description && <p className="border-b border-border py-5 text-sm leading-7 text-ink-muted">{product.description}</p>}

            {colorSwatches.length > 0 && (
              <fieldset className="border-b border-border py-5">
                <legend className="mb-3 flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-[.14em] text-ink">
                  <span>{t('products.colors')}</span>
                  {selectedColor && (
                    <span className="inline-flex items-center gap-1.5 normal-case tracking-normal text-ink-muted">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: selectedColor.hex }}
                        aria-hidden="true"
                      />
                      {selectedColor.name}
                    </span>
                  )}
                </legend>
                <ColorSwatches
                  swatches={colorSwatches}
                  selectedVariantId={selectedVariant?.id ?? null}
                  onSelect={(swatch) => selectVariant(swatch.variant)}
                  size="md"
                  groupLabel={t('products.colors')}
                />
                {variantSelectionRequired && (
                  <p className="mt-3 text-[11px] font-medium text-ink-muted">{t(colorSwatches.length ? 'products.selectColorFirst' : 'products.selectVariant')}</p>
                )}
              </fieldset>
            )}

            {nonColorVariants.length > 0 && (
              <fieldset className="border-b border-border py-5">
                <legend className="mb-3 flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-[.14em] text-ink">
                  <span>{t('products.variant')}</span>
                  {selectedVariant && !selectedColor && <span className="normal-case tracking-normal text-ink-muted">{selectedVariant.title}</span>}
                </legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {nonColorVariants.map((variant) => {
                    const unavailable = variant.trackInventory && !product.allowBackorder && !variant.stock?.inStock;
                    const title = variant.title || variant.attributes.map((attribute) => attribute.label).join(' · ') || variant.sku;
                    return (
                      <label key={variant.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border p-3 transition ${Number(selectedVariantId) === variant.id ? 'border-navy bg-navy/5' : 'border-border bg-surface hover:border-navy/50'}`}>
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="radio"
                            name="variant"
                            value={variant.id}
                            checked={Number(selectedVariantId) === variant.id}
                            onChange={() => selectVariant(variant)}
                            className="accent-navy"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-medium text-ink">{title}{variant.iphoneModel?.modelName ? ` — ${variant.iphoneModel.modelName}` : ''}</span>
                            {unavailable && <span className="mt-1 block text-[9px] uppercase tracking-[.1em] text-clay">{t('products.outOfStock')}</span>}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-semibold">{formatCurrency(variant.price ?? product.price, storeConfig.currency, language)}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {product.compatibleIphoneModels.length > 0 && (
              <fieldset className="border-b border-border py-5">
                <legend className="mb-3 text-[10px] font-semibold uppercase tracking-[.14em] text-ink">
                  {t('products.compatibleModel')}
                </legend>
                <div role="radiogroup" aria-label={t('products.compatibleModel')} className="flex max-w-full flex-wrap gap-2">
                  {product.compatibleIphoneModels.map((model) => {
                    const selected = Number(selectedModelId) === model.id;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setSelectedModelId(String(model.id));
                          setSelectionError('');
                        }}
                        className={`min-h-10 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000919] ${selected ? 'border-[#000919] bg-[#000919] text-white' : 'border-border bg-white text-ink hover:border-[#000919] hover:text-[#000919]'}`}
                      >
                        {model.modelName}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            <div className="space-y-5 py-5">
              <div className="flex items-center justify-between gap-3">
                <span className={`inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.12em] ${stockLabel === 'outOfStock' ? 'text-clay' : stockLabel === 'lowQuantity' ? 'text-bronze' : 'text-navy'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${stockLabel === 'outOfStock' ? 'bg-clay' : stockLabel === 'lowQuantity' ? 'bg-bronze' : 'bg-navy'}`} />
                  {t(`products.${stockLabel}`)}
                </span>
                {currentStock?.trackInventory && currentStock.stockQuantity > 0 && currentStock.stockQuantity <= 3 && (
                  <span className="text-[10px] text-ink-muted">{t('products.onlyLeft', { count: currentStock.stockQuantity })}</span>
                )}
              </div>

              <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-surface px-4 py-3.5">
                <Store size={17} className="mt-0.5 shrink-0 text-navy" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-ink">{t('products.pickupInformation')}</p>
                  <p className="mt-1 text-[11px] leading-5 text-ink-muted">{t('products.pickupReadiness')}</p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex min-h-12 items-center justify-between overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface sm:w-36">
                  <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} disabled={quantity <= 1} aria-label={t('products.decreaseQuantity')} className="grid h-12 w-11 place-items-center text-ink-muted transition hover:text-ink disabled:opacity-30"><Minus size={14} /></button>
                  <input
                    type="number"
                    min="1"
                    max={maxQuantity}
                    value={quantity}
                    onChange={(event) => setQuantity(Math.max(1, Math.min(100, Number(event.target.value) || 1)))}
                    aria-label={t('cart.quantity')}
                    className="w-12 bg-transparent text-center text-sm font-medium outline-none"
                  />
                  <button type="button" onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))} disabled={quantity >= maxQuantity} aria-label={t('products.increaseQuantity')} className="grid h-12 w-11 place-items-center text-ink-muted transition hover:text-ink disabled:opacity-30"><Plus size={14} /></button>
                </div>
                <button
                  type="button"
                  disabled={!isAvailable || variantSelectionRequired || (currentStock?.trackInventory && !product.allowBackorder && quantity > currentStock.stockQuantity)}
                  onClick={addToCart}
                  className="store-button-primary flex-1"
                >
                  {isAvailable ? <>{t('products.addToCart')}<ArrowRight size={15} /></> : t('products.outOfStock')}
                </button>
              </div>
              {whatsappInquiryUrl && (
                <a
                  href={whatsappInquiryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-navy/25 bg-white px-4 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
                >
                  <WhatsAppIcon className="h-5 w-5" />
                  {t('products.askAboutProduct')}
                </a>
              )}
              {selectionError && <p className="text-sm text-clay" role="alert">{selectionError}</p>}
              <p className="flex items-start gap-2 text-[10px] leading-5 text-ink-muted">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-bronze" />
                {t('products.priceStockNote')}
              </p>
            </div>
          </div>
        </div>

        {product.category?.slug && (
          <section className="mt-12 space-y-6 border-t border-border pt-8">
            <SectionHeading eyebrow={t('products.relatedEyebrow')} title={t('products.relatedTitle')} />
            {relatedLoading ? (
              <LoadingSpinner label={t('common.loading')} />
            ) : relatedError ? (
              <p className="border border-clay/30 bg-surface p-5 text-sm text-clay" role="alert">{t('products.relatedLoadError', { error: relatedError })}</p>
            ) : relatedProducts.length > 0 ? (
              <ProductGrid products={relatedProducts} />
            ) : (
              <p className="border-y border-border py-6 text-sm text-ink-muted">{t('products.noRelated')}</p>
            )}
          </section>
        )}
      </section>
    </div>
  );
}
