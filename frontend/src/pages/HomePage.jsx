import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, MessageCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ProductGrid } from '../components/catalog/ProductGrid';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { SectionHeading } from '../components/common/SectionHeading';
import { fetchBanners, fetchCategories, fetchProductCollection } from '../services/catalogService';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { useLanguage } from '../hooks/useLanguage';
import { API_ORIGIN } from '../utils/apiBase';
import { resolveImageUrl } from '../utils/imageUrl';

const EMPTY_SECTION = { products: [], loading: true, error: null };
const COLLECTIONS = [
  { key: 'featured', collection: 'featured', to: '/shop?featured=true' },
  { key: 'newArrivals', collection: 'newArrivals', to: '/shop?newArrival=true' },
  { key: 'bestSellers', collection: 'bestSellers', to: '/shop?bestSeller=true' },
];

function ProductSection({ section, title, eyebrow, to, onRetry, t }) {
  return (
    <section className="space-y-7">
      <SectionHeading eyebrow={eyebrow} title={title} action={t('shop.viewAll')} to={to} />
      {section.loading ? (
        <LoadingSpinner label={t('common.loading')} />
      ) : section.error ? (
        <div className="rounded-[var(--radius-card)] border border-clay/30 bg-surface p-5 text-sm text-clay" role="alert">
          <p>{t('shop.loadError', { error: section.error })}</p>
          <button type="button" onClick={onRetry} className="mt-3 text-xs font-semibold uppercase tracking-wider underline underline-offset-4">
            {t('common.retry')}
          </button>
        </div>
      ) : section.products.length === 0 ? (
        <p className="border-y border-border py-6 text-sm text-ink-muted">{t('shop.emptyBody')}</p>
      ) : (
        <ProductGrid products={section.products} className="store-product-grid-home" />
      )}
    </section>
  );
}

function safeBannerUrl(value) {
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export function HomePage() {
  const { t } = useTranslation();
  const { isRtl, language } = useLanguage();
  const [banners, setBanners] = useState([]);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [bannerError, setBannerError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);
  const [sections, setSections] = useState({
    featured: { ...EMPTY_SECTION },
    newArrivals: { ...EMPTY_SECTION },
    bestSellers: { ...EMPTY_SECTION },
  });
  const [reloadVersion, setReloadVersion] = useState(0);

  useDocumentMeta({
    title: `${t('brand.name')} — ${t('brand.tagline')}`,
    description: t('home.heroSubtitle'),
  });

  useEffect(() => {
    const controller = new AbortController();
    setCategoriesLoading(true);
    setCategoriesError(null);
    fetchCategories(controller.signal)
      .then(setCategories)
      .catch((error) => {
        if (!controller.signal.aborted) {
          setCategories([]);
          setCategoriesError(error.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoriesLoading(false);
      });

    setBannerError(null);
    fetchBanners(controller.signal)
      .then(setBanners)
      .catch((error) => {
        if (!controller.signal.aborted) {
          setBanners([]);
          setBannerError(error.message);
        }
      });

    setSections({
      featured: { ...EMPTY_SECTION },
      newArrivals: { ...EMPTY_SECTION },
      bestSellers: { ...EMPTY_SECTION },
    });
    for (const { key, collection } of COLLECTIONS) {
      fetchProductCollection(collection, { page: 1, limit: 8, lang: language }, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setSections((current) => ({ ...current, [key]: { products: result.products, loading: false, error: null } }));
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setSections((current) => ({ ...current, [key]: { products: [], loading: false, error: error.message } }));
          }
        });
    }

    return () => controller.abort();
  }, [language, reloadVersion]);

  const sliderBanners = banners.filter((banner) => Boolean(safeBannerUrl(banner.imagePath)));

  useEffect(() => {
    setActiveBannerIndex(0);
  }, [sliderBanners.length]);

  useEffect(() => {
    if (bannerPaused || sliderBanners.length < 2) return undefined;
    const timer = window.setInterval(
      () => setActiveBannerIndex((index) => (index + 1) % sliderBanners.length),
      3500
    );
    return () => window.clearInterval(timer);
  }, [bannerPaused, sliderBanners.length]);

  const rootCategories = categories.filter((category) => category.parentId === null);
  const featuredCategories = rootCategories.slice(0, 8);
  const hero = sliderBanners[activeBannerIndex] || sliderBanners[0];
  const fallbackImage = useMemo(
    () => COLLECTIONS
      .flatMap(({ key }) => sections[key].products)
      .find((product) => product.mainImage)?.mainImage || null,
    [sections]
  );
  const heroImage = hero?.imagePath || fallbackImage;
  const heroUrl = safeBannerUrl(hero?.buttonUrl);
  const DirectionalArrow = isRtl ? ArrowLeft : ArrowRight;
  const sectionLabels = {
    featured: { eyebrow: t('home.featuredEyebrow'), title: t('home.featuredTitle') },
    newArrivals: { eyebrow: t('home.newArrivalsEyebrow'), title: t('home.newArrivalsTitle') },
    bestSellers: { eyebrow: t('home.bestSellersEyebrow'), title: t('home.bestSellersTitle') },
  };

  return (
    <div>
      <section className="overflow-hidden bg-navy text-white">
        <div className="store-container grid min-h-[560px] items-stretch gap-7 py-7 md:grid-cols-[.72fr_1.28fr] md:gap-9 md:py-9 lg:min-h-[680px]">
          <div className="flex flex-col items-start justify-center py-7 md:py-12">
            <p className="mb-6 flex items-center gap-3 text-[9px] font-semibold uppercase tracking-[.24em] text-white/80 sm:text-[10px]">
              <span className="h-px w-8 bg-white/70" />{t('home.eyebrow')}
            </p>
            <h1 className="max-w-[620px] font-display text-5xl font-medium leading-[.99] tracking-[-.02em] sm:text-6xl lg:text-[76px]">
              {hero?.title || t('home.heroTitle')}
            </h1>
            <p className="mt-6 max-w-lg text-sm leading-7 text-white/80 sm:text-base sm:leading-8">
              {hero?.subtitle || t('home.heroSubtitle')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={heroUrl || '/shop'} className="inline-flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] bg-white px-5 text-[10px] font-semibold uppercase tracking-[.13em] text-navy transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-100 sm:px-7">
                {hero?.buttonText || t('home.ctaShop')}<DirectionalArrow size={15} />
              </Link>
              <Link to="/about" className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-white/35 px-5 text-[10px] font-semibold uppercase tracking-[.13em] text-white transition-all duration-200 hover:border-white hover:bg-navy-hover sm:px-7">
                {t('home.ctaAbout')}
              </Link>
            </div>
            {bannerError && <p className="mt-5 text-xs text-white/70" role="alert">{t('home.bannerLoadError', { error: bannerError })}</p>}
          </div>

          <div
            className="relative min-h-[340px] overflow-hidden rounded-[var(--radius-panel)] border border-white/15 bg-white/[.04] md:min-h-0"
            onMouseEnter={() => setBannerPaused(true)}
            onMouseLeave={() => setBannerPaused(false)}
            onFocusCapture={() => setBannerPaused(true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setBannerPaused(false);
            }}
            onTouchStart={() => setBannerPaused(true)}
            onTouchEnd={() => setBannerPaused(false)}
            aria-label={t('home.bannerSliderLabel')}
          >
            {sliderBanners.length > 0 ? sliderBanners.map((banner, index) => (
              <picture key={banner.id} className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${index === activeBannerIndex ? 'opacity-100' : 'opacity-0'}`}>
                {banner.mobileImagePath && <source media="(max-width: 640px)" srcSet={resolveImageUrl(banner.mobileImagePath, API_ORIGIN)} />}
                <img
                  src={resolveImageUrl(banner.imagePath, API_ORIGIN)}
                  alt={index === activeBannerIndex ? banner.title || t('home.heroImageAlt') : ''}
                  fetchPriority={index === activeBannerIndex ? 'high' : 'auto'}
                  loading={index === activeBannerIndex ? 'eager' : 'lazy'}
                  aria-hidden={index !== activeBannerIndex}
                  className="h-full w-full object-cover"
                />
              </picture>
            )) : heroImage ? (
              <img src={resolveImageUrl(heroImage, API_ORIGIN)} alt={t('home.heroImageAlt')} fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="absolute inset-5 rounded-[var(--radius-card)] border border-white/15" />
                <span className="font-display text-[clamp(12rem,34vw,27rem)] font-medium leading-none text-white/[.08]" aria-hidden="true">A</span>
                <span className="absolute bottom-8 text-[9px] uppercase tracking-[.35em] text-white/55">{t('brand.location')}</span>
              </div>
            )}
            {heroImage && <div className="absolute inset-0 bg-gradient-to-t from-navy-dark/50 via-transparent to-transparent" />}
            <div className="absolute bottom-4 end-4 rounded-[var(--radius-control)] border border-white/35 bg-navy/55 px-3 py-2 text-[8px] uppercase tracking-[.2em] text-white/85 backdrop-blur-sm sm:bottom-6 sm:end-6">
              {t('brand.name')} · {String(activeBannerIndex + 1).padStart(2, '0')}
            </div>
            {sliderBanners.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label={t('home.previousBanner')}
                  onClick={() => setActiveBannerIndex((index) => (index - 1 + sliderBanners.length) % sliderBanners.length)}
                  className="absolute start-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/45 bg-navy/45 text-white backdrop-blur-sm transition hover:bg-navy/80 sm:start-5 sm:h-12 sm:w-12"
                >
                  {isRtl ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
                </button>
                <button
                  type="button"
                  aria-label={t('home.nextBanner')}
                  onClick={() => setActiveBannerIndex((index) => (index + 1) % sliderBanners.length)}
                  className="absolute end-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/45 bg-navy/45 text-white backdrop-blur-sm transition hover:bg-navy/80 sm:end-5 sm:h-12 sm:w-12"
                >
                  {isRtl ? <ArrowLeft size={18} /> : <ArrowRight size={18} />}
                </button>
                <div className="absolute bottom-5 start-1/2 flex -translate-x-1/2 items-center gap-2" role="group" aria-label={t('home.bannerSliderLabel')}>
                  {sliderBanners.map((banner, index) => (
                    <button
                      type="button"
                      key={banner.id}
                      aria-label={t('home.goToBanner', { number: index + 1 })}
                      aria-current={index === activeBannerIndex ? 'true' : undefined}
                      onClick={() => setActiveBannerIndex(index)}
                      className={`h-2.5 rounded-full border border-white/80 transition-all ${index === activeBannerIndex ? 'w-7 bg-white' : 'w-2.5 bg-white/40 hover:bg-white/80'}`}
                    />
                  ))}
                </div>
                <span className="sr-only" aria-live="polite">
                  {t('home.bannerPosition', { current: activeBannerIndex + 1, total: sliderBanners.length })}
                </span>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="store-container store-section space-y-8">
        <SectionHeading eyebrow={t('shop.eyebrow')} title={t('shop.categoriesTitle')} action={t('shop.viewAll')} />
        {categoriesLoading ? (
          <LoadingSpinner label={t('common.loading')} />
        ) : categoriesError ? (
          <div className="rounded-[var(--radius-card)] border border-clay/30 bg-surface p-5 text-sm text-clay" role="alert">
            <p>{t('shop.categoryLoadError', { error: categoriesError })}</p>
            <button type="button" onClick={() => setReloadVersion((version) => version + 1)} className="mt-3 text-xs font-semibold uppercase tracking-wider underline underline-offset-4">
              {t('common.retry')}
            </button>
          </div>
        ) : rootCategories.length === 0 ? (
          <p className="border-y border-border py-6 text-sm text-ink-muted">{t('shop.noCategories')}</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {featuredCategories.map((category, index) => (
              <Link
                key={category.id}
                to={`/shop?category=${encodeURIComponent(category.slug)}`}
                className="group relative flex min-w-0 aspect-[16/10] flex-col justify-between overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-navy/40 hover:shadow-card sm:p-5"
              >
                {category.imagePath && (
                  <>
                    <img src={resolveImageUrl(category.imagePath, API_ORIGIN)} alt={category.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105" />
                    <span className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/35 to-navy/15" />
                  </>
                )}
                <span className={`relative text-[11px] font-semibold uppercase tracking-[.18em] ${category.imagePath ? 'text-white/80' : 'text-bronze'}`}>{String(index + 1).padStart(2, '0')}</span>
                <span className="relative">
                  <span className={`block font-display text-2xl font-medium leading-tight sm:text-2xl ${category.imagePath ? 'text-white' : 'text-ink'}`}>{category.name}</span>
                  <span className={`mt-2 flex items-center justify-between gap-2 text-[11px] uppercase tracking-[.13em] ${category.imagePath ? 'text-white/85' : 'text-ink-muted'}`}>
                    {t('shop.categoryProductCount', { count: category.productCount })}
                    <ArrowUpRight size={15} className={`transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${category.imagePath ? 'text-white/80' : 'text-navy'}`} />
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="store-container space-y-20 pb-20 sm:space-y-24">
        {COLLECTIONS.map(({ key }) => (
          <ProductSection
            key={key}
            section={sections[key]}
            eyebrow={sectionLabels[key].eyebrow}
            title={sectionLabels[key].title}
            to={COLLECTIONS.find((collection) => collection.key === key).to}
            onRetry={() => setReloadVersion((version) => version + 1)}
            t={t}
          />
        ))}
      </div>

      <section className="bg-surface">
        <div className="store-container grid gap-8 py-12 sm:py-14 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
          <div className="max-w-2xl">
            <p className="store-eyebrow">{t('home.brandEyebrow')}</p>
            <h2 className="mt-4 font-display text-4xl font-medium leading-tight text-ink sm:text-5xl">{t('home.brandTitle')}</h2>
            <p className="mt-5 text-sm leading-7 text-ink-muted sm:text-base sm:leading-8">{t('home.brandBody')}</p>
            <Link to="/about" className="mt-7 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.15em] text-cedar underline underline-offset-4">
              {t('home.ctaAbout')}<ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="grid grid-cols-1 divide-y divide-border border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:rtl:divide-x-reverse">
            <div className="flex gap-4 py-5 sm:block sm:px-5 sm:py-2">
              <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-bronze" strokeWidth={1.5} />
              <span className="block">
                <span className="block font-display text-xl font-medium text-ink">{t('home.trustPriceTitle')}</span>
                <span className="mt-1 block text-xs leading-5 text-ink-muted">{t('home.trustPriceBody')}</span>
              </span>
            </div>
            <div className="flex gap-4 py-5 sm:block sm:px-5 sm:py-2">
              <BadgeCheck className="mt-1 h-5 w-5 shrink-0 text-bronze" strokeWidth={1.5} />
              <span className="block">
                <span className="block font-display text-xl font-medium text-ink">{t('home.trustStockTitle')}</span>
                <span className="mt-1 block text-xs leading-5 text-ink-muted">{t('home.trustStockBody')}</span>
              </span>
            </div>
            <div className="flex gap-4 py-5 sm:block sm:px-5 sm:py-2">
              <MessageCircle className="mt-1 h-5 w-5 shrink-0 text-bronze" strokeWidth={1.5} />
              <span className="block">
                <span className="block font-display text-xl font-medium text-ink">{t('home.trustSupportTitle')}</span>
                <span className="mt-1 block text-xs leading-5 text-ink-muted">{t('home.trustSupportBody')}</span>
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
