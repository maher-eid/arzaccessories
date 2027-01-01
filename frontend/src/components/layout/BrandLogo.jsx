import { API_ORIGIN } from '../../utils/apiBase';
import { resolveImageUrl } from '../../utils/imageUrl';

export function BrandLogo({ storeConfig, className = '' }) {
  const desktopLogo = storeConfig.logoDesktop || storeConfig.logoMobile;
  const mobileLogo = storeConfig.logoMobile || desktopLogo;

  if (!desktopLogo) return null;

  return (
    <picture className={`inline-flex shrink-0 items-center ${className}`}>
      {mobileLogo && <source media="(max-width: 639px)" srcSet={resolveImageUrl(mobileLogo, API_ORIGIN)} />}
      <img
        src={resolveImageUrl(desktopLogo, API_ORIGIN)}
        alt={storeConfig.storeName}
        style={{
          maxWidth: `${Math.min(storeConfig.logoWidth * 1.15, 240)}px`,
          maxHeight: `${storeConfig.logoHeight * 1.15}px`,
        }}
        className="h-auto w-auto object-contain"
      />
    </picture>
  );
}
