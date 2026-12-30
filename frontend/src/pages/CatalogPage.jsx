import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDownWideNarrow, Filter, Search, X } from 'lucide-react';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { SectionHeading } from '../components/common/SectionHeading';
import { ProductGrid } from '../components/catalog/ProductGrid';
import { CatalogFilters } from '../components/catalog/CatalogFilters';
import { fetchCategories, fetchIphoneModels, fetchProducts } from '../services/catalogService';
import { useLanguage } from '../hooks/useLanguage';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

const EMPTY_FILTERS = {
  q: '',
  category: '',
  subcategory: '',
  iphoneModel: '',
  minPrice: '',
  maxPrice: '',
  availability: 'all',
  sort: 'newest',
};

function readFilters(params) {
  return Object.fromEntries(
    Object.keys(EMPTY_FILTERS).map((key) => [key, params.get(key) || EMPTY_FILTERS[key]])
  );
}

export function CatalogPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsKey = searchParams.toString();
  const params = useMemo(() => new URLSearchParams(paramsKey), [paramsKey]);
  const [filters, setFilters] = useState(() => readFilters(params));
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState(null);
  const [iphoneModels, setIphoneModels] = useState([]);
  const [iphoneModelsError, setIphoneModelsError] = useState(null);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const closeFiltersRef = useRef(null);

  useDocumentMeta({ title: t('shop.title'), description: t('shop.subtitle') });

  useEffect(() => {
    setFilters(readFilters(params));
  }, [params]);

  useEffect(() => {
    const controller = new AbortController();
    setCategoryError(null);
    setIphoneModelsError(null);
    fetchCategories(controller.signal)
      .then(setCategories)
      .catch((err) => {
        if (!controller.signal.aborted) setCategoryError(err.message);
      });
    fetchIphoneModels(controller.signal)
      .then(setIphoneModels)
      .catch((err) => {
        if (!controller.signal.aborted) setIphoneModelsError(err.message);
      });
    return () => controller.abort();
  }, [language]);

  useEffect(() => {
    const controller = new AbortController();
    const page = params.get('page') || '1';
    const query = Object.fromEntries(params.entries());
    setLoading(true);
    setError(null);
    fetchProducts({ ...query, page, limit: 24, lang: language }, controller.signal)
      .then((result) => {
        setProducts(result.products);
        setPagination(result.pagination);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setProducts([]);
          setPagination(null);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [paramsKey, language, params, reloadVersion]);

  useEffect(() => {
    if (filtersOpen) closeFiltersRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape') setFiltersOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filtersOpen]);

  function writeFilters(nextFilters) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(nextFilters)) {
      if (value && !(key === 'availability' && value === 'all') && !(key === 'sort' && value === 'newest')) {
        next.set(key, value);
      }
    }
    next.set('page', '1');
    setSearchParams(next);
  }

  function applyFilters(event) {
    event.preventDefault();
    writeFilters(filters);
    setFiltersOpen(false);
  }

  function clearFilters() {
    setFilters({ ...EMPTY_FILTERS });
    setSearchParams({});
    setFiltersOpen(false);
  }

  function changePage(page) {
    const next = new URLSearchParams(params);
    next.set('page', String(page));
    setSearchParams(next);
  }

  return (
    <>
      <section className="store-container pb-16 pt-10 sm:pb-20 sm:pt-14">
        <header className="mb-8 border-b border-border pb-7 sm:mb-10 sm:pb-9">
          <p className="store-eyebrow">{t('shop.eyebrow')}</p>
          <h1 className="mt-3 font-display text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl">{t('shop.title')}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{t('shop.subtitle')}</p>
        </header>

        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <form onSubmit={applyFilters} role="search" className="flex min-h-12 flex-1 items-center overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface transition focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/10">
            <Search size={17} className="ms-4 shrink-0 text-ink-muted" />
            <label htmlFor="catalog-search" className="sr-only">{t('shop.search')}</label>
            <input
              id="catalog-search"
              type="search"
              value={filters.q}
              onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
              placeholder={t('shop.searchPlaceholder')}
              className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm outline-none placeholder:text-ink-muted"
            />
            {filters.q && <button type="button" onClick={() => setFilters((current) => ({ ...current, q: '' }))} aria-label={t('shop.clearSearch')} className="px-3 text-ink-muted hover:text-ink"><X size={15} /></button>}
            <button type="submit" className="hidden min-h-12 border-s border-border px-5 text-[10px] font-semibold uppercase tracking-[.12em] text-navy transition hover:bg-surface-muted sm:block">
              {t('shop.search')}
            </button>
          </form>
          <div className="flex gap-2 lg:hidden">
            <button type="button" onClick={() => setFiltersOpen(true)} className="store-button-secondary flex-1">
              <Filter size={15} />{t('shop.filters')}
            </button>
            <label className="flex flex-1 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-3">
              <ArrowDownWideNarrow size={15} className="shrink-0 text-bronze" />
              <span className="sr-only">{t('shop.sort')}</span>
              <select value={filters.sort} onChange={(event) => writeFilters({ ...filters, sort: event.target.value })} className="min-w-0 flex-1 bg-transparent py-3 text-xs outline-none">
                <option value="newest">{t('shop.newest')}</option>
                <option value="price_asc">{t('shop.priceLowHigh')}</option>
                <option value="price_desc">{t('shop.priceHighLow')}</option>
                <option value="bestselling">{t('shop.bestSelling')}</option>
              </select>
            </label>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-40 border-t border-border pt-5">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="font-display text-2xl font-medium">{t('shop.filters')}</h2>
              </div>
              <CatalogFilters
                filters={filters}
                setFilters={setFilters}
                categories={categories}
                iphoneModels={iphoneModels}
                onApply={applyFilters}
                onClear={clearFilters}
              />
              {categoryError && <p className="mt-4 text-xs text-clay" role="alert">{t('shop.categoryLoadError', { error: categoryError })}</p>}
              {iphoneModelsError && <p className="mt-3 text-xs text-clay" role="alert">{t('shop.modelLoadError', { error: iphoneModelsError })}</p>}
            </div>
          </aside>

          <div className="min-w-0">
            <div className="mb-5 flex items-center justify-between gap-4 border-b border-border pb-4">
              <p className="text-xs text-ink-muted">
                {loading ? t('common.loading') : t('shop.results', { count: pagination?.total ?? products.length })}
              </p>
              <label className="hidden items-center gap-2 text-[10px] font-semibold uppercase tracking-[.12em] text-ink-muted lg:flex">
                {t('shop.sort')}
                <select value={filters.sort} onChange={(event) => writeFilters({ ...filters, sort: event.target.value })} className="border-0 bg-transparent py-2 text-xs font-medium text-ink outline-none">
                  <option value="newest">{t('shop.newest')}</option>
                  <option value="price_asc">{t('shop.priceLowHigh')}</option>
                  <option value="price_desc">{t('shop.priceHighLow')}</option>
                  <option value="bestselling">{t('shop.bestSelling')}</option>
                </select>
              </label>
            </div>
            {categoryError && <p className="mb-4 text-sm text-clay lg:hidden" role="alert">{t('shop.categoryLoadError', { error: categoryError })}</p>}
            {iphoneModelsError && <p className="mb-4 text-sm text-clay lg:hidden" role="alert">{t('shop.modelLoadError', { error: iphoneModelsError })}</p>}
            {error && (
              <div className="rounded-[var(--radius-card)] border border-clay/30 bg-surface p-5 text-sm text-clay" role="alert">
                <p>{t('shop.loadError', { error })}</p>
                <button type="button" onClick={() => setReloadVersion((version) => version + 1)} className="mt-3 text-xs font-semibold uppercase tracking-wider underline underline-offset-4">
                  {t('common.retry')}
                </button>
              </div>
            )}
            {loading ? (
              <LoadingSpinner label={t('common.loading')} />
            ) : error ? null : (
              products.length === 0 ? (
                <div className="border-y border-border py-16 text-center">
                  <p className="store-eyebrow">{t('shop.emptyEyebrow')}</p>
                  <h2 className="mt-3 font-display text-3xl font-medium">{t('shop.emptyTitle')}</h2>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-ink-muted">{t('shop.emptyBody')}</p>
                  <button type="button" onClick={clearFilters} className="store-button-secondary mt-6">{t('shop.clearFilters')}</button>
                </div>
              ) : (
                <>
                  <ProductGrid products={products} />
                  {pagination && pagination.totalPages > 1 && (
                    <nav className="mt-12 flex items-center justify-center gap-5 border-t border-border pt-6" aria-label={t('shop.pagination')}>
                      <button type="button" onClick={() => changePage(pagination.page - 1)} disabled={!pagination.hasPrev} className="store-button-secondary min-h-10 px-4 py-2 text-[9px] disabled:opacity-40">
                        {t('shop.previous')}
                      </button>
                      <span className="text-xs text-ink-muted">{t('shop.pageOf', { page: pagination.page, total: pagination.totalPages })}</span>
                      <button type="button" onClick={() => changePage(pagination.page + 1)} disabled={!pagination.hasNext} className="store-button-secondary min-h-10 px-4 py-2 text-[9px] disabled:opacity-40">
                        {t('shop.next')}
                      </button>
                    </nav>
                  )}
                </>
              )
            )}
          </div>
        </div>
      </section>

      {filtersOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden" role="presentation">
          <button type="button" onClick={() => setFiltersOpen(false)} className="absolute inset-0 bg-navy/55" aria-label={t('shop.closeFilters')} />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filters-title"
            onClick={(event) => event.stopPropagation()}
            className="store-menu-animate absolute inset-y-0 end-0 flex w-[min(90vw,410px)] flex-col overflow-y-auto rounded-s-[var(--radius-panel)] bg-canvas p-5 shadow-menu sm:p-7"
          >
            <div className="mb-7 flex items-center justify-between border-b border-border pb-4">
              <h2 id="mobile-filters-title" className="font-display text-3xl font-medium">{t('shop.filters')}</h2>
              <button ref={closeFiltersRef} type="button" onClick={() => setFiltersOpen(false)} className="store-icon-button" aria-label={t('shop.closeFilters')}><X size={18} /></button>
            </div>
            <CatalogFilters
              filters={filters}
              setFilters={setFilters}
              categories={categories}
              iphoneModels={iphoneModels}
              onApply={applyFilters}
              onClear={clearFilters}
            />
            {(categoryError || iphoneModelsError) && (
              <p className="mt-5 text-xs text-clay" role="alert">
                {categoryError ? t('shop.categoryLoadError', { error: categoryError }) : t('shop.modelLoadError', { error: iphoneModelsError })}
              </p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
