import { createContext, useEffect, useMemo, useState } from 'react';
import { LanguageProvider } from './LanguageContext';
import { CartProvider } from './CartContext';
import { apiClient } from '../services/apiClient';

export const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [storeConfig, setStoreConfig] = useState({
    storeName: import.meta.env.VITE_APP_NAME || 'Arz Accessories',
    currency: 'USD',
    whatsappNumber: import.meta.env.VITE_WHATSAPP_NUMBER || '+96176545166',
    logoDesktop: '',
    logoMobile: '',
    logoWidth: 180,
    logoHeight: 48,
    announcementMessages: [],
  });
  const [storeConfigError, setStoreConfigError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    apiClient.get('/settings/public', { signal: controller.signal })
      .then((response) => {
        const settings = response?.data?.settings;
        if (!settings || typeof settings !== 'object') {
          throw new Error('The public store settings API returned an invalid response.');
        }
        const currency = typeof settings.currency === 'string' && /^[A-Z]{3}$/.test(settings.currency)
          ? settings.currency
          : null;
        if (!currency) throw new Error('The public store settings contain an invalid currency.');

        setStoreConfig((current) => ({
          ...current,
          storeName: settings.store_name || current.storeName,
          currency,
          whatsappNumber: settings.whatsapp_number || current.whatsappNumber,
          logoDesktop: settings.branding_logo_desktop_path || '',
          logoMobile: settings.branding_logo_mobile_path || '',
          logoWidth: Number(settings.branding_logo_width) || 180,
          logoHeight: Number(settings.branding_logo_height) || 48,
          announcementMessages: Array.isArray(settings.announcement_messages)
            ? settings.announcement_messages
            : [],
        }));
        setStoreConfigError(null);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setStoreConfigError(error.message);
      });
    return () => controller.abort();
  }, []);

  const value = useMemo(
    () => ({
      storeConfig,
      setStoreConfig,
      storeConfigError,
    }),
    [storeConfig, storeConfigError]
  );

  return (
    <AppContext.Provider value={value}>
      <LanguageProvider>
        <CartProvider>{children}</CartProvider>
      </LanguageProvider>
    </AppContext.Provider>
  );
}
