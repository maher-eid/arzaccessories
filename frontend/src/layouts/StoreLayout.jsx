import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { FloatingSupportWidgets } from '../components/layout/FloatingSupportWidgets';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { useCart } from '../hooks/useCart';
import { useStoreConfig } from '../hooks/useStoreConfig';

export function StoreLayout() {
  const { t } = useTranslation();
  const { cartNotice } = useCart();
  const { storeConfigError } = useStoreConfig();

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <Navbar />
      {storeConfigError && (
        <p role="alert" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
          {t('common.storeSettingsError', { error: storeConfigError })}
        </p>
      )}
      <main className="flex-1">
        <Outlet />
      </main>
      {cartNotice && (
        <div
          className="fixed bottom-5 left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-[var(--radius-control)] bg-navy px-4 py-3 text-sm font-medium text-white shadow-[var(--shadow-float)]"
          role="status"
          aria-live="polite"
        >
          <Check size={16} className="shrink-0" />
          <span className="min-w-0 break-words">{t('cart.addedSuccess')}</span>
        </div>
      )}
      <Footer />
      <FloatingSupportWidgets />
    </div>
  );
}
