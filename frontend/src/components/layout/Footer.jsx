import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Facebook, Instagram, MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStoreConfig } from '../../hooks/useStoreConfig';
import { fetchCategories } from '../../services/catalogService';
import { BrandLogo } from './BrandLogo';

const SOCIAL_LINKS = [
  { name: 'Instagram', href: 'https://www.instagram.com/ArzAccessories', icon: Instagram },
  { name: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61586315327150&mibextid=wwXIfr', icon: Facebook },
];

export function Footer() {
  const { t } = useTranslation();
  const { storeConfig } = useStoreConfig();
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState(null);
  const whatsapp = String(storeConfig.whatsappNumber || '').replace(/\D/g, '');

  useEffect(() => {
    const controller = new AbortController();
    fetchCategories(controller.signal)
      .then(setCategories)
      .catch((error) => {
        if (!controller.signal.aborted) {
          setCategories([]);
          setCategoryError(error.message);
        }
      });
    return () => controller.abort();
  }, []);

  const rootCategories = categories.filter((category) => category.parentId === null).slice(0, 4);

  return (
    <footer className="mt-12 bg-navy text-white">
      <div className="store-container grid gap-8 py-10 sm:py-12 lg:grid-cols-[1.4fr_.8fr_.9fr_1fr] lg:gap-8">
        <div className="max-w-sm">
          <Link to="/" className="inline-flex items-center gap-3">
            {storeConfig.logoDesktop || storeConfig.logoMobile ? (
              <span className="inline-flex max-w-full rounded-lg bg-white px-2 py-1">
                <BrandLogo storeConfig={storeConfig} />
              </span>
            ) : (
              <>
                <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-control)] border border-white/30 font-display text-2xl font-semibold transition hover:border-white hover:bg-navy-hover">A</span>
                <span>
                  <span className="block font-display text-2xl font-semibold">{storeConfig.storeName}</span>
                  <span className="mt-1 block text-[9px] uppercase tracking-[.22em] text-white/75">{t('brand.tagline')}</span>
                </span>
              </>
            )}
          </Link>
          <p className="mt-5 text-sm leading-7 text-white/75">{t('footer.description')}</p>
          {whatsapp && (
            <a
              href={`https://wa.me/${whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.12em] text-white transition hover:text-white/75"
            >
              <MessageCircle size={16} />{t('contact.whatsappCta')}<ArrowUpRight size={14} />
            </a>
          )}
        </div>

        <div>
          <h2 className="text-[10px] font-semibold uppercase tracking-[.2em] text-white/75">{t('footer.shopHeading')}</h2>
          <ul className="mt-5 space-y-3 text-sm text-white/80">
            <li><Link to="/shop" className="transition hover:text-white">{t('shop.title')}</Link></li>
            {rootCategories.map((category) => (
              <li key={category.id}>
                <Link to={`/shop?category=${encodeURIComponent(category.slug)}`} className="transition hover:text-white">{category.name}</Link>
              </li>
            ))}
            <li><Link to="/shop" className="transition hover:text-white">{t('nav.shopByIphone')}</Link></li>
            {categoryError && <li role="alert" className="text-xs text-white/70">{t('footer.categoriesLoadError')}</li>}
          </ul>
        </div>

        <div>
          <h2 className="text-[10px] font-semibold uppercase tracking-[.2em] text-white/75">{t('footer.customerCare')}</h2>
          <ul className="mt-5 space-y-3 text-sm text-white/80">
            <li><Link to="/contact" className="transition hover:text-white">{t('nav.contact')}</Link></li>
            <li><Link to="/refund-policy" className="transition hover:text-white">{t('footer.deliveryReturns')}</Link></li>
            <li><Link to="/privacy-policy" className="transition hover:text-white">{t('footer.privacy')}</Link></li>
            <li><Link to="/terms" className="transition hover:text-white">{t('footer.terms')}</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-[10px] font-semibold uppercase tracking-[.2em] text-white/75">{t('footer.connect')}</h2>
          <p className="mt-5 max-w-xs text-sm leading-6 text-white/75">{t('footer.connectDescription')}</p>
          <div className="mt-5 flex items-center gap-2">
            {SOCIAL_LINKS.map(({ name, href, icon: Icon }) => (
              <a
                key={name}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={name}
                className="grid h-10 w-10 place-items-center rounded-[var(--radius-control)] border border-white/25 text-white/85 transition hover:-translate-y-0.5 hover:border-white hover:bg-navy-hover hover:text-white"
              >
                <Icon size={16} strokeWidth={1.6} />
              </a>
            ))}
            <a
              href="https://www.tiktok.com/@arzaccessories"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok"
              className="grid h-10 w-10 place-items-center rounded-[var(--radius-control)] border border-white/25 text-[10px] font-bold text-white/85 transition hover:-translate-y-0.5 hover:border-white hover:bg-navy-hover hover:text-white"
            >
              TT
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/15 bg-navy-dark/35">
        <div className="store-container flex flex-col gap-3 pb-24 pt-5 text-[10px] uppercase tracking-[.13em] text-white/70 sm:flex-row sm:items-center sm:justify-between sm:py-5">
          <p>{t('brand.copyright')}</p>
          <p>{t('brand.tagline')} · {t('brand.location')}</p>
        </div>
      </div>
    </footer>
  );
}
