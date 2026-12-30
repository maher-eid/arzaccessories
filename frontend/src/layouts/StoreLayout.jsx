import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { FloatingSupportWidgets } from '../components/layout/FloatingSupportWidgets';
import { useTranslation } from 'react-i18next';
import { useStoreConfig } from '../hooks/useStoreConfig';

export function StoreLayout() {
  const { t } = useTranslation();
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
      <Footer />
      <FloatingSupportWidgets />
    </div>
  );
}
