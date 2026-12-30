import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import { isLightColor } from '../../utils/productColors';

export function ColorSwatches({
  swatches = [],
  selectedVariantId = null,
  onSelect,
  maxVisible = null,
  moreTo = null,
  size = 'md',
  groupLabel,
  className = '',
}) {
  const { t } = useTranslation();
  const { isRtl } = useLanguage();
  const buttonRefs = useRef([]);

  if (!Array.isArray(swatches) || swatches.length === 0) {
    return null;
  }

  const visibleSwatches = maxVisible && swatches.length > maxVisible
    ? swatches.slice(0, maxVisible)
    : swatches;
  const hiddenCount = swatches.length - visibleSwatches.length;

  const sizeClass = size === 'sm' ? 'h-5 w-5' : 'h-7 w-7 sm:h-8 sm:w-8';

  function handleKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight') {
      nextIndex = isRtl
        ? (index - 1 + visibleSwatches.length) % visibleSwatches.length
        : (index + 1) % visibleSwatches.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = isRtl
        ? (index + 1) % visibleSwatches.length
        : (index - 1 + visibleSwatches.length) % visibleSwatches.length;
    } else if (event.key === 'ArrowDown') {
      nextIndex = (index + 1) % visibleSwatches.length;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (index - 1 + visibleSwatches.length) % visibleSwatches.length;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = visibleSwatches[nextIndex];
      buttonRefs.current[nextIndex]?.focus();
      if (target) onSelect?.(target);
    }
  }

  const selectedIndex = visibleSwatches.findIndex(
    (swatch) => Number(swatch.variantId) === Number(selectedVariantId)
  );

  return (
    <div
      role="radiogroup"
      aria-label={groupLabel || t('products.colors')}
      className={`flex flex-wrap items-center gap-2 ${className}`}
    >
      {visibleSwatches.map((swatch, index) => {
        const isSelected = Number(swatch.variantId) === Number(selectedVariantId);
        const light = isLightColor(swatch.hex);
        const tooltipLabel = swatch.available
          ? swatch.name
          : `${swatch.name} (${t('products.outOfStock')})`;
        const isTabbable = selectedIndex === -1 ? index === 0 : isSelected;

        return (
          <button
            key={swatch.variantId}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={tooltipLabel}
            title={tooltipLabel}
            tabIndex={isTabbable ? 0 : -1}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onSelect?.(swatch);
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`group/swatch relative grid ${sizeClass} shrink-0 place-items-center rounded-full transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 ${
              isSelected
                ? 'scale-105 ring-2 ring-navy ring-offset-2 ring-offset-canvas'
                : 'hover:scale-105'
            } ${!swatch.available ? 'opacity-55' : ''}`}
          >
            <span
              className={`block h-full w-full rounded-full ${
                light ? 'border border-ink/25' : 'border border-black/15'
              }`}
              style={{ backgroundColor: swatch.hex }}
              aria-hidden="true"
            />
            {!swatch.available && (
              <span
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                aria-hidden="true"
              >
                <span className="h-[1.5px] w-full -rotate-45 rounded-full bg-white shadow-[0_0_2px_rgba(0,0,0,0.85)]" />
              </span>
            )}
          </button>
        );
      })}

      {hiddenCount > 0 && (
        moreTo ? (
          <Link
            to={moreTo}
            aria-label={t('products.moreColors', { count: hiddenCount })}
            title={t('products.moreColors', { count: hiddenCount })}
            className="inline-flex h-5 items-center rounded-full border border-border bg-surface px-1.5 text-[10px] font-semibold text-ink-muted transition hover:border-navy hover:text-navy"
          >
            +{hiddenCount}
          </Link>
        ) : (
          <span
            aria-label={t('products.moreColors', { count: hiddenCount })}
            className="inline-flex h-5 items-center rounded-full border border-border bg-surface px-1.5 text-[10px] font-semibold text-ink-muted"
          >
            +{hiddenCount}
          </span>
        )
      )}
    </div>
  );
}
