export function BrandLogo({ storeConfig, className = '' }) {
  const desktopLogo = storeConfig.logoDesktop || storeConfig.logoMobile;
  const mobileLogo = storeConfig.logoMobile || desktopLogo;

  if (!desktopLogo) return null;

  return (
    <picture className={`inline-flex shrink-0 items-center ${className}`}>
      {mobileLogo && <source media="(max-width: 639px)" srcSet={mobileLogo} />}
      <img
        src={desktopLogo}
        alt={storeConfig.storeName}
        style={{
          maxWidth: `${storeConfig.logoWidth}px`,
          maxHeight: `${storeConfig.logoHeight}px`,
        }}
        className="h-auto w-auto object-contain"
      />
    </picture>
  );
}
