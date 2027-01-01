import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  Menu,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { AnnouncementTicker } from './AnnouncementTicker';
import { BrandLogo } from './BrandLogo';
import { useCart } from '../../hooks/useCart';
import { API_ORIGIN } from '../../utils/apiBase';
import { resolveImageUrl } from '../../utils/imageUrl';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { fetchCategories, fetchIphoneModels } from '../../services/catalogService';

function SearchForm({ value, onChange, onSubmit, mobile = false, t }) {
  return (
    <form
      role="search"
      onSubmit={onSubmit}
      className={`flex items-center overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface transition focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/10 ${mobile ? 'w-full' : 'w-full max-w-[420px]'}`}
    >
      <label htmlFor={mobile ? 'mobile-store-search' : 'store-search'} className="sr-only">
        {t('nav.search')}
      </label>
      <input
        id={mobile ? 'mobile-store-search' : 'store-search'}
        type="search"
        value={value}
        onChange={onChange}
        placeholder={t('nav.searchPlaceholder')}
        className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-sm outline-none placeholder:text-ink-muted"
      />
      <button type="submit" className="px-3 text-ink-muted transition hover:text-navy" aria-label={t('nav.search')}>
        <Search size={17} strokeWidth={1.7} />
      </button>
    </form>
  );
}

function CategoryMenu({ categories, loading, error, onClose, t }) {
  const roots = categories.filter((category) => category.parentId === null);

  if (loading) return <p className="p-6 text-sm text-ink-muted" role="status">{t('nav.categoriesLoading')}</p>;
  if (error) return <p className="p-6 text-sm text-red-700" role="alert">{t('nav.categoriesLoadError', { error })}</p>;
  if (roots.length === 0) return <p className="p-6 text-sm text-ink-muted">{t('shop.noCategories')}</p>;

  return (
    <div className="grid gap-6 p-6 sm:grid-cols-2 lg:grid-cols-3">
      {roots.map((category) => {
        const children = categories.filter((item) => item.parentId === category.id);
        return (
          <section key={category.id}>
            <Link
              to={`/shop?category=${encodeURIComponent(category.slug)}`}
              onClick={onClose}
              className="group flex items-center justify-between gap-3 border-b border-border pb-3 font-display text-xl font-medium text-ink transition hover:text-navy"
            >
              <span className="flex min-w-0 items-center gap-3">
                {category.imagePath && (
                  <img
                    src={resolveImageUrl(category.imagePath, API_ORIGIN)}
                    alt=""
                    loading="lazy"
                    className="h-9 w-9 shrink-0 rounded-[var(--radius-control)] border border-border object-cover"
                  />
                )}
                <span className="truncate">{category.name}</span>
              </span>
              <ArrowUpRight size={15} className="shrink-0 text-bronze opacity-0 transition group-hover:opacity-100" />
            </Link>
            <p className="mt-2 text-[10px] uppercase tracking-[.16em] text-ink-muted">
              {t('shop.results', { count: category.productCount })}
            </p>
            {children.length > 0 && (
              <ul className="mt-3 space-y-2">
                {children.map((child) => (
                  <li key={child.id}>
                    <Link
                      to={`/shop?category=${encodeURIComponent(category.slug)}&subcategory=${encodeURIComponent(child.slug)}`}
                      onClick={onClose}
                      className="text-sm text-ink-muted transition hover:text-cedar"
                    >
                      {child.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ModelMenu({ groups, loading, error, onClose, t }) {
  if (loading) return <p className="p-6 text-sm text-ink-muted" role="status">{t('nav.modelsLoading')}</p>;
  if (error) return <p className="p-6 text-sm text-red-700" role="alert">{t('nav.modelsLoadError', { error })}</p>;
  if (groups.length === 0) return <p className="p-6 text-sm text-ink-muted">{t('nav.noModels')}</p>;

  return (
    <div className="grid max-h-[65vh] gap-x-8 gap-y-7 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map(([generation, models]) => (
        <section key={generation}>
          <h2 className="mb-3 border-b border-border pb-2 text-[10px] font-semibold uppercase tracking-[.2em] text-bronze">
            {t('shop.iphoneGeneration', { generation })}
          </h2>
          <ul className="space-y-1">
            {models.map((model) => (
              <li key={model.id}>
                <Link
                  to={`/shop?iphoneModel=${encodeURIComponent(model.slug)}`}
                  onClick={onClose}
                  className="block py-1.5 text-sm text-ink-muted transition hover:translate-x-1 hover:text-cedar"
                >
                  {model.modelName}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function Navbar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { itemCount } = useCart();
  const { storeConfig } = useStoreConfig();
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);
  const [iphoneModels, setIphoneModels] = useState([]);
  const [iphoneModelsLoading, setIphoneModelsLoading] = useState(true);
  const [iphoneModelsError, setIphoneModelsError] = useState(null);
  const [openMenu, setOpenMenu] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchCategories(controller.signal)
      .then(setCategories)
      .catch((error) => {
        if (!controller.signal.aborted) setCategoriesError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoriesLoading(false);
      });
    fetchIphoneModels(controller.signal)
      .then(setIphoneModels)
      .catch((error) => {
        if (!controller.signal.aborted) setIphoneModelsError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIphoneModelsLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function handleFocusSearch() {
      const isMobile = window.innerWidth < 768;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (isMobile) {
        setOpenMenu('');
        setMobileOpen(false);
        setSearchOpen(true);
        window.setTimeout(() => {
          const input = document.getElementById('mobile-store-search');
          input?.focus({ preventScroll: true });
        }, 120);
      } else {
        setOpenMenu('');
        window.setTimeout(() => {
          const input = document.getElementById('store-search');
          input?.focus({ preventScroll: true });
          input?.select?.();
        }, 80);
      }
    }

    window.addEventListener('arz:focus-search', handleFocusSearch);
    return () => window.removeEventListener('arz:focus-search', handleFocusSearch);
  }, []);

  const modelGroups = useMemo(() => {
    const grouped = new Map();
    for (const model of iphoneModels) {
      if (!grouped.has(model.generation)) grouped.set(model.generation, []);
      grouped.get(model.generation).push(model);
    }
    return [...grouped.entries()];
  }, [iphoneModels]);

  function submitSearch(event) {
    event.preventDefault();
    const search = query.trim();
    if (!search) return;
    navigate(`/shop?q=${encodeURIComponent(search)}`);
    setSearchOpen(false);
    setMobileOpen(false);
  }

  function closeMenus() {
    setOpenMenu('');
    setMobileOpen(false);
    setSearchOpen(false);
  }

  const navLink = ({ isActive }) =>
    `relative py-3 text-[11px] font-semibold uppercase tracking-[.13em] transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-left after:scale-x-0 after:bg-cedar after:transition-transform hover:text-cedar hover:after:scale-x-100 ${isActive ? 'text-cedar after:scale-x-100' : 'text-ink-muted'}`;

  return (
    <header className="sticky top-0 z-50 border-b border-border/80 bg-canvas/95 backdrop-blur-md">
      <AnnouncementTicker />

      <div className="store-container flex min-h-[72px] items-center justify-between gap-4 py-2">
        <Link to="/" onClick={closeMenus} aria-label={`${storeConfig.storeName} — ${t('brand.tagline')}`} className="group flex min-w-0 items-center gap-2 sm:gap-3">
          {storeConfig.logoDesktop || storeConfig.logoMobile ? (
            <BrandLogo storeConfig={storeConfig} className="max-w-[42vw] sm:max-w-[240px]" />
          ) : (
            <>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-control)] border border-navy/25 font-display text-xl font-semibold tracking-[.08em] text-navy transition-colors group-hover:bg-navy group-hover:text-white sm:h-11 sm:w-11 sm:text-[22px]">
                A
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-xl font-semibold leading-none tracking-[.02em] text-ink sm:text-[26px]">
                  {storeConfig.storeName}
                </span>
                <span className="mt-1 block truncate text-[8px] font-semibold uppercase tracking-[.15em] text-bronze sm:text-[10px] sm:tracking-[.23em]">
                  {t('brand.tagline')}
                </span>
              </span>
            </>
          )}
        </Link>

        <div className="hidden flex-1 justify-center px-6 md:flex">
          <SearchForm value={query} onChange={(event) => setQuery(event.target.value)} onSubmit={submitSearch} t={t} />
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            className="store-icon-button h-9 w-9 md:hidden sm:h-11 sm:w-11"
            onClick={() => {
              setSearchOpen((open) => !open);
              setMobileOpen(false);
            }}
            aria-label={t('nav.search')}
            aria-expanded={searchOpen}
          >
            <Search size={18} strokeWidth={1.7} />
          </button>
          <Link to="/cart" aria-label={t('nav.cartWithCount', { count: itemCount })} className="relative inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-2.5 text-ink transition-all duration-200 hover:border-navy hover:text-navy sm:h-11 sm:px-4">
            <ShoppingBag size={18} strokeWidth={1.7} />
            <span className="hidden text-[10px] font-semibold uppercase tracking-[.12em] sm:inline">{t('nav.cart')}</span>
            {itemCount > 0 && (
              <span className="absolute -end-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-clay px-1 text-[9px] font-semibold text-white">
                {itemCount}
              </span>
            )}
          </Link>
          <LanguageSwitcher className="hidden sm:inline-flex" buttonClassName="border-0 bg-transparent px-2" />
          <button
            type="button"
            className="store-icon-button h-9 w-9 md:hidden sm:h-11 sm:w-11"
            onClick={() => {
              setMobileOpen((open) => !open);
              setSearchOpen(false);
            }}
            aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.menu')}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-border px-5 py-3 md:hidden">
          <SearchForm value={query} onChange={(event) => setQuery(event.target.value)} onSubmit={submitSearch} mobile t={t} />
        </div>
      )}

      <div className="hidden border-t border-border/70 md:block">
        <nav className="store-container flex h-[48px] items-center justify-center gap-7 lg:gap-10" aria-label={t('nav.mainNavigation')}>
          <NavLink to="/" end className={navLink}>{t('nav.home')}</NavLink>
          <NavLink to="/shop" className={navLink}>{t('nav.shop')}</NavLink>
          <div className="relative h-full">
            <button
              type="button"
              onClick={() => setOpenMenu((menu) => menu === 'categories' ? '' : 'categories')}
              className="flex h-full items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.13em] text-ink-muted transition hover:text-cedar"
              aria-expanded={openMenu === 'categories'}
              aria-controls="store-category-menu"
            >
              {t('nav.shopByCategory')}<ChevronDown size={13} className={`transition-transform ${openMenu === 'categories' ? 'rotate-180' : ''}`} />
            </button>
            {openMenu === 'categories' && (
              <div id="store-category-menu" className="store-menu-animate absolute start-0 top-full z-50 mt-2 w-[min(90vw,760px)] overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface shadow-menu">
                <CategoryMenu categories={categories} loading={categoriesLoading} error={categoriesError} onClose={closeMenus} t={t} />
              </div>
            )}
          </div>
          <div className="relative h-full">
            <button
              type="button"
              onClick={() => setOpenMenu((menu) => menu === 'models' ? '' : 'models')}
              className="flex h-full items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.13em] text-ink-muted transition hover:text-navy"
              aria-expanded={openMenu === 'models'}
              aria-controls="store-model-menu"
            >
              {t('nav.shopByIphone')}<ChevronDown size={13} className={`transition-transform ${openMenu === 'models' ? 'rotate-180' : ''}`} />
            </button>
            {openMenu === 'models' && (
              <div id="store-model-menu" className="store-menu-animate absolute start-0 top-full z-50 mt-2 w-[min(90vw,800px)] overflow-hidden rounded-[var(--radius-panel)] border border-border bg-surface shadow-menu">
                <ModelMenu groups={modelGroups} loading={iphoneModelsLoading} error={iphoneModelsError} onClose={closeMenus} t={t} />
              </div>
            )}
          </div>
          <NavLink to="/about" className={navLink}>{t('nav.about')}</NavLink>
          <NavLink to="/contact" className={navLink}>{t('nav.contact')}</NavLink>
        </nav>
      </div>

      {mobileOpen && (
        <nav className="max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-border bg-canvas px-5 pb-6 pt-3 md:hidden" aria-label={t('nav.mainNavigation')}>
          <div className="mb-3">
            <SearchForm value={query} onChange={(event) => setQuery(event.target.value)} onSubmit={submitSearch} mobile t={t} />
          </div>
          <NavLink to="/" end onClick={closeMenus} className={({ isActive }) => `block border-b border-border py-3 text-sm ${isActive ? 'font-semibold text-cedar' : 'text-ink'}`}>{t('nav.home')}</NavLink>
          <NavLink to="/shop" onClick={closeMenus} className={({ isActive }) => `block border-b border-border py-3 text-sm ${isActive ? 'font-semibold text-cedar' : 'text-ink'}`}>{t('nav.shop')}</NavLink>
          <details className="border-b border-border py-3">
            <summary className="cursor-pointer list-none text-sm font-medium text-ink">{t('nav.shopByCategory')}</summary>
            <div className="pt-3">
              <CategoryMenu categories={categories} loading={categoriesLoading} error={categoriesError} onClose={closeMenus} t={t} />
            </div>
          </details>
          <details className="border-b border-border py-3">
            <summary className="cursor-pointer list-none text-sm font-medium text-ink">{t('nav.shopByIphone')}</summary>
            <div className="pt-3">
              <ModelMenu groups={modelGroups} loading={iphoneModelsLoading} error={iphoneModelsError} onClose={closeMenus} t={t} />
            </div>
          </details>
          <NavLink to="/about" onClick={closeMenus} className="block border-b border-border py-3 text-sm text-ink">{t('nav.about')}</NavLink>
          <NavLink to="/contact" onClick={closeMenus} className="block border-b border-border py-3 text-sm text-ink">{t('nav.contact')}</NavLink>
          <LanguageSwitcher className="mt-4 inline-flex" />
        </nav>
      )}
    </header>
  );
}
