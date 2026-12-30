import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export function CatalogFilters({
  filters,
  setFilters,
  categories,
  iphoneModels,
  onApply,
  onClear,
}) {
  const { t } = useTranslation();
  const rootCategories = categories.filter((category) => category.parentId === null);
  const selectedCategory = categories.find((category) => category.slug === filters.category);
  const subcategories = categories.filter((category) => category.parentId === selectedCategory?.id);
  const modelGenerations = useMemo(
    () => [...new Set(iphoneModels.map((model) => model.generation))],
    [iphoneModels]
  );

  function update(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  return (
    <form onSubmit={onApply} className="space-y-6">
      <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.13em] text-ink">
        <span>{t('shop.category')}</span>
        <select value={filters.category} onChange={(event) => {
          setFilters((current) => ({ ...current, category: event.target.value, subcategory: '' }));
        }} className="store-field normal-case tracking-normal">
          <option value="">{t('shop.allCategories')}</option>
          {rootCategories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
        </select>
      </label>

      <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.13em] text-ink">
        <span>{t('shop.subcategory')}</span>
        <select
          value={filters.subcategory}
          onChange={(event) => update('subcategory', event.target.value)}
          disabled={!filters.category || subcategories.length === 0}
          className="store-field normal-case tracking-normal disabled:opacity-50"
        >
          <option value="">{t('shop.allSubcategories')}</option>
          {subcategories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
        </select>
      </label>

      <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.13em] text-ink">
        <span>{t('shop.iphoneModel')}</span>
        <select value={filters.iphoneModel} onChange={(event) => update('iphoneModel', event.target.value)} className="store-field normal-case tracking-normal">
          <option value="">{t('shop.allModels')}</option>
          {modelGenerations.map((generation) => (
            <optgroup key={generation} label={t('shop.iphoneGeneration', { generation })}>
              {iphoneModels.filter((model) => model.generation === generation).map((model) => (
                <option key={model.id} value={model.slug}>{model.modelName}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <div>
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.13em] text-ink">{t('shop.priceRange')}</p>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className="sr-only">{t('shop.minPrice')}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={filters.minPrice}
              onChange={(event) => update('minPrice', event.target.value)}
              placeholder={t('shop.minPrice')}
              className="store-field text-xs"
            />
          </label>
          <label>
            <span className="sr-only">{t('shop.maxPrice')}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={filters.maxPrice}
              onChange={(event) => update('maxPrice', event.target.value)}
              placeholder={t('shop.maxPrice')}
              className="store-field text-xs"
            />
          </label>
        </div>
      </div>

      <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.13em] text-ink">
        <span>{t('shop.availability')}</span>
        <select value={filters.availability} onChange={(event) => update('availability', event.target.value)} className="store-field normal-case tracking-normal">
          <option value="all">{t('shop.anyAvailability')}</option>
          <option value="in_stock">{t('shop.inStock')}</option>
          <option value="out_of_stock">{t('shop.outOfStock')}</option>
        </select>
      </label>

      <div className="space-y-3 border-t border-border pt-5">
        <button type="submit" className="store-button-primary w-full">
          {t('shop.applyFilters')}
        </button>
        <button type="button" onClick={onClear} className="w-full py-2 text-[10px] font-semibold uppercase tracking-[.13em] text-ink-muted underline underline-offset-4 transition hover:text-cedar">
          {t('shop.clearFilters')}
        </button>
      </div>
    </form>
  );
}
