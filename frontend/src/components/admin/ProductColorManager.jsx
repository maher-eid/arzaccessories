import { useEffect, useMemo } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { Button } from './AdminUi';
import { HEX_COLOR_PATTERN, normalizeHexColor } from '../../utils/productColors';

const UPLOAD_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '')
  .replace(/\/api\/?$/, '')
  .replace(/\/+$/, '');

function resolveImageHref(path) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  return `${UPLOAD_ORIGIN}${path}`;
}

export function createEmptyColorOption() {
  return {
    localKey: globalThis.crypto?.randomUUID?.() || `color-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    id: null,
    name: '',
    nameAr: '',
    hex: '#000919',
    sku: '',
    price: '',
    stockQuantity: '0',
    trackInventory: true,
    isActive: true,
    iphoneModelId: null,
    extraAttributes: [],
    existingImages: [],
    pendingFile: null,
  };
}

function ColorOptionPreview({ option, onRemovePending, onDeleteExisting, disabled }) {
  const pendingUrl = useMemo(
    () => (option.pendingFile ? URL.createObjectURL(option.pendingFile) : ''),
    [option.pendingFile]
  );

  useEffect(() => {
    if (!pendingUrl) return undefined;
    return () => URL.revokeObjectURL(pendingUrl);
  }, [pendingUrl]);

  const existingImage = option.existingImages?.[0] || null;

  if (pendingUrl) {
    return (
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <img src={pendingUrl} alt={option.name || 'New color image'} className="h-full w-full object-cover" />
        <button
          type="button"
          onClick={onRemovePending}
          disabled={disabled}
          aria-label="Remove selected image"
          className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-slate-900/80 text-white hover:bg-rose-600"
        >
          <X size={11} />
        </button>
      </div>
    );
  }

  if (existingImage) {
    return (
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <img
          src={resolveImageHref(existingImage.imagePath)}
          alt={existingImage.altText || option.name || 'Color image'}
          className="h-full w-full object-cover"
        />
        <button
          type="button"
          onClick={() => onDeleteExisting(existingImage)}
          disabled={disabled}
          aria-label={`Delete image for ${option.name || 'color'}`}
          className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-slate-900/80 text-white hover:bg-rose-600"
        >
          <X size={11} />
        </button>
      </div>
    );
  }

  return null;
}

export function ProductColorManager({
  enabled,
  onToggleEnabled,
  colors,
  onChangeColors,
  onDeleteExistingImage,
  canViewCosts = false,
  disabled = false,
}) {
  function updateOption(localKey, patch) {
    onChangeColors(
      colors.map((item) => (item.localKey === localKey ? { ...item, ...patch } : item))
    );
  }

  function addOption() {
    onChangeColors([...colors, createEmptyColorOption()]);
  }

  function removeOption(localKey) {
    onChangeColors(colors.filter((item) => item.localKey !== localKey));
  }

  function moveOption(index, direction) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= colors.length) return;
    const copy = [...colors];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIndex, 0, moved);
    onChangeColors(copy);
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={enabled}
            disabled={disabled}
            onChange={(event) => onToggleEnabled(event.target.checked)}
            className="h-4 w-4 accent-[#000919]"
          />
          Enable color options
        </label>
        {enabled && (
          <Button type="button" variant="secondary" disabled={disabled} onClick={addOption}>
            <Plus size={15} />Add color
          </Button>
        )}
      </div>

      <p className="text-xs leading-5 text-slate-500">
        Each color maps directly to a real product variant with its own SKU, stock quantity, optional price override, and optional color-specific image.
      </p>

      {enabled && (
        <div className="space-y-3">
          {colors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <p className="text-sm font-medium text-slate-700">No colors added yet</p>
              <p className="mt-1 text-xs text-slate-500">Add one or more colors like Red (#D83232), Black (#111111), or Navy Blue (#000919).</p>
              <Button type="button" variant="secondary" disabled={disabled} onClick={addOption} className="mt-4">
                <Plus size={15} />Add first color
              </Button>
            </div>
          ) : (
            colors.map((option, index) => {
              const normalized = normalizeHexColor(option.hex);
              const hexInvalid = Boolean(option.hex) && !HEX_COLOR_PATTERN.test(option.hex.trim());
              const pickerValue = normalized || '#000919';

              return (
                <article
                  key={option.localKey}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-6 w-6 shrink-0 rounded-full border border-slate-300"
                        style={{ backgroundColor: pickerValue }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-slate-800">
                        {option.name.trim() || `Color #${index + 1}`}
                      </span>
                      {option.id && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          Variant #{option.id}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveOption(index, -1)}
                        disabled={disabled || index === 0}
                        aria-label={`Move ${option.name || `color ${index + 1}`} up`}
                        title="Move up"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveOption(index, 1)}
                        disabled={disabled || index === colors.length - 1}
                        aria-label={`Move ${option.name || `color ${index + 1}`} down`}
                        title="Move down"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeOption(option.localKey)}
                        disabled={disabled}
                        aria-label={`Remove ${option.name || `color ${index + 1}`}`}
                        title="Remove color"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="block space-y-1 text-xs font-semibold text-slate-600">
                      Color name (English) *
                      <input
                        type="text"
                        required
                        disabled={disabled}
                        placeholder="e.g. Navy Blue"
                        value={option.name}
                        onChange={(event) => updateOption(option.localKey, { name: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#000919]"
                      />
                    </label>

                    <label className="block space-y-1 text-xs font-semibold text-slate-600">
                      Color name (Arabic, optional)
                      <input
                        type="text"
                        dir="rtl"
                        disabled={disabled}
                        placeholder="مثال: أزرق كحلي"
                        value={option.nameAr}
                        onChange={(event) => updateOption(option.localKey, { nameAr: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#000919]"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="block text-xs font-semibold text-slate-600">Color &amp; HEX *</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          disabled={disabled}
                          aria-label={`Pick color for ${option.name || `color ${index + 1}`}`}
                          value={pickerValue}
                          onChange={(event) =>
                            updateOption(option.localKey, { hex: event.target.value.toUpperCase() })
                          }
                          className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                        />
                        <input
                          type="text"
                          required
                          disabled={disabled}
                          placeholder="#000919"
                          maxLength={7}
                          aria-label={`HEX value for ${option.name || `color ${index + 1}`}`}
                          value={option.hex}
                          onChange={(event) => {
                            let val = event.target.value.trim();
                            if (val && !val.startsWith('#')) val = `#${val}`;
                            updateOption(option.localKey, { hex: val });
                          }}
                          className={`w-full rounded-xl border bg-white px-3 py-2 font-mono text-sm font-normal uppercase outline-none ${hexInvalid ? 'border-rose-400 focus:border-rose-600' : 'border-slate-200 focus:border-[#000919]'}`}
                        />
                      </div>
                      {hexInvalid && (
                        <p className="text-[11px] text-rose-600">Enter a valid HEX code (e.g. #D83232)</p>
                      )}
                    </div>

                    <label className="block space-y-1 text-xs font-semibold text-slate-600">
                      Variant SKU
                      <input
                        type="text"
                        disabled={disabled}
                        placeholder="Optional SKU"
                        value={option.sku}
                        onChange={(event) => updateOption(option.localKey, { sku: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#000919]"
                      />
                    </label>
                  </div>

                  <div className={`grid gap-3 sm:grid-cols-2 ${canViewCosts ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
                    <label className="block space-y-1 text-xs font-semibold text-slate-600">
                      Price override (optional)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={disabled}
                        placeholder="Use base price"
                        value={option.price}
                        onChange={(event) => updateOption(option.localKey, { price: event.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#000919]"
                      />
                    </label>

                    {canViewCosts && (
                      <label className="block space-y-1 text-xs font-semibold text-slate-600">
                        Cost price (private)
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={disabled}
                          placeholder="Optional"
                          value={option.costPrice ?? ''}
                          onChange={(event) => updateOption(option.localKey, { costPrice: event.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#000919]"
                        />
                      </label>
                    )}

                    <label className="block space-y-1 text-xs font-semibold text-slate-600">
                      Stock quantity *
                      <input
                        type="number"
                        step="1"
                        min="0"
                        required
                        disabled={disabled}
                        value={option.stockQuantity}
                        onChange={(event) =>
                          updateOption(option.localKey, { stockQuantity: event.target.value })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[#000919]"
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-4 self-end pb-2">
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={option.trackInventory}
                          onChange={(event) =>
                            updateOption(option.localKey, { trackInventory: event.target.checked })
                          }
                          className="accent-[#000919]"
                        />
                        Track stock
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={option.isActive}
                          onChange={(event) =>
                            updateOption(option.localKey, { isActive: event.target.checked })
                          }
                          className="accent-[#000919]"
                        />
                        Active
                      </label>
                    </div>

                    <div className="flex items-center gap-3 self-end">
                      <ColorOptionPreview
                        option={option}
                        disabled={disabled}
                        onRemovePending={() => updateOption(option.localKey, { pendingFile: null })}
                        onDeleteExisting={(image) => onDeleteExistingImage?.(option.localKey, image)}
                      />
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#000919] hover:bg-white">
                        <ImagePlus size={14} />
                        <span>{option.pendingFile || option.existingImages?.length ? 'Replace image' : 'Color image'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          disabled={disabled}
                          className="sr-only"
                          onChange={(event) => {
                            const file = event.target.files?.[0] || null;
                            event.target.value = '';
                            if (file) updateOption(option.localKey, { pendingFile: file });
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
