import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Edit3, Eye, ImagePlus, Plus, Search, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import {
  Button,
  DataTable,
  EmptyState,
  LoadingState,
  PageHeading,
  Panel,
  SelectField,
  StatusNotice,
  TextField,
} from '../../components/admin/AdminUi';
import { ProductColorManager } from '../../components/admin/ProductColorManager';
import { CategoryImageUploadField } from '../../components/admin/CategoryImageUploadField';
import { StoreBrandingSettings } from '../../components/admin/StoreBrandingSettings';
import { HomepageBannerSettings } from '../../components/admin/HomepageBannerSettings';
import { ShippingSettings } from '../../components/admin/ShippingSettings';
import {
  getColorAttribute,
  getProductColorSwatches,
  normalizeHexColor,
} from '../../utils/productColors';

const money = (value) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(value || 0));
const fieldClass = 'grid gap-4 sm:grid-cols-2';

function imageHref(path) {
  const uploadOrigin = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/+$/, '');
  return path?.startsWith('http') ? path : `${uploadOrigin}${path || ''}`;
}

function ProductImageRoleSelector({ images, onPrimary, onSecondary, onRemoveSecondary, onDelete, disabled = false }) {
  if (!images?.length) {
    return <EmptyState title="No product images" body="Upload images in the Image Library before assigning primary or secondary images." />;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {images.map((image) => (
        <article key={image.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="aspect-square bg-slate-100">
            <img src={imageHref(image.imagePath)} alt={image.altText || ''} className="h-full w-full object-contain" />
          </div>
          <div className="space-y-2 p-3">
            <p className="truncate text-xs text-slate-500">{image.altText || `Image #${image.id}`}</p>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" variant="secondary" disabled={disabled || image.isMain || image.isSecondary} onClick={() => onPrimary(image)}>
                {image.isMain ? 'Primary image' : 'Set as primary'}
              </Button>
              {image.isSecondary ? (
                <Button type="button" variant="secondary" disabled={disabled} onClick={onRemoveSecondary}>
                  Secondary image · Remove
                </Button>
              ) : (
                <Button type="button" variant="secondary" disabled={disabled || image.isMain} onClick={() => onSecondary(image)}>
                  Set as secondary
                </Button>
              )}
              {onDelete && <Button type="button" variant="secondary" disabled={disabled} onClick={() => onDelete(image)}>Delete</Button>}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function Pagination({ page, pagination, onChange }) {
  if (!pagination || pagination.totalPages < 2) return null;
  return <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500"><span>Page {page} of {pagination.totalPages} · {pagination.total} records</span><div className="flex gap-2"><Button variant="secondary" disabled={!pagination.hasPrev} onClick={() => onChange(page - 1)}><ChevronLeft size={15} />Previous</Button><Button variant="secondary" disabled={!pagination.hasNext} onClick={() => onChange(page + 1)}>Next<ChevronRight size={15} /></Button></div></div>;
}

function useAction() {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const perform = async (action, successMessage = 'Changes saved successfully.') => {
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const result = await action();
      setSuccess(successMessage);
      return result;
    } catch (requestError) {
      setError(requestError.message);
      return null;
    } finally {
      setSaving(false);
    }
  };
  return { error, success, saving, setError, perform, setSuccess };
}

function ProductsPage({ admin }) {
  const canViewCosts = admin.roles.includes('super_admin') || admin.permissions.includes('analytics.view');
  const canManage = admin.roles.includes('super_admin') || admin.permissions.includes('products.manage');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [iphoneModels, setIphoneModels] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const action = useAction();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [productResponse, categoryResponse, modelResponse] = await Promise.all([
        apiClient.get(`/admin/products?page=${page}&limit=50&status=all&q=${encodeURIComponent(query)}`),
        apiClient.get('/admin/categories'),
        apiClient.get('/admin/iphone-models'),
      ]);
      setProducts(productResponse.data || []);
      setPagination(productResponse.meta?.pagination || null);
      setCategories(categoryResponse.data.categories || []);
      setIphoneModels(modelResponse.data.models || []);
    } catch (error) {
      action.setError(error.message);
    } finally {
      setLoading(false);
    }
  }, [page, query]);
  useEffect(() => { load(); }, [load]);

  function startCreate() {
    setEditing(null);
    setForm({
      name: '', nameAr: '', description: '', descriptionAr: '', shortDescription: '', sku: '', slug: '',
      categoryId: '', subcategoryId: '', productType: 'physical', price: '', originalPrice: '', costPrice: '',
      stockQuantity: '0', trackInventory: true, allowBackorder: false, isCustomizable: false,
      isFeatured: false, isNewArrival: false, isBestSeller: false, weightGrams: '',
      compatibleIphoneModelIds: [], status: 'draft',
      hasVariants: false, enableColors: false, colorOptions: [],
      showAdvancedVariants: false, variantsJson: '[]',
    });
  }

  function startEdit(product) {
    setEditing(product.id);
    const activeVariants = (product.variants || []).filter((variant) => variant.isActive);
    const colorRows = [];
    const nonColorVariants = [];

    for (const variant of activeVariants) {
      const colorAttr = getColorAttribute(variant);
      if (colorAttr) {
        const extraAttributes = (variant.attributes || [])
          .filter((item) => item.attributeCode !== 'color' && item.displayType !== 'color')
          .map((item) => ({
            attributeCode: item.attributeCode,
            displayType: item.displayType,
            labelEn: item.labels?.en || item.label,
            labelAr: item.labels?.ar || '',
            swatchValue: item.swatchValue || null,
          }));
        const variantImages = (product.images || []).filter(
          (img) => Number(img.variantId) === Number(variant.id)
        );
        colorRows.push({
          localKey: `variant-${variant.id}`,
          id: variant.id,
          name: colorAttr.labels?.en || colorAttr.label || variant.title || '',
          nameAr: colorAttr.labels?.ar || '',
          hex: normalizeHexColor(colorAttr.swatchValue) || '#000919',
          sku: variant.sku || '',
          price: variant.price !== null && variant.price !== undefined ? String(variant.price) : '',
          ...(canViewCosts ? { costPrice: variant.costPrice !== null && variant.costPrice !== undefined ? String(variant.costPrice) : '' } : {}),
          stockQuantity: String(variant.stockQuantity ?? 0),
          trackInventory: Boolean(variant.trackInventory),
          isActive: Boolean(variant.isActive),
          iphoneModelId: variant.iphoneModel?.id || null,
          extraAttributes,
          existingImages: variantImages,
          pendingFile: null,
        });
      } else {
        nonColorVariants.push({
          ...(variant.id ? { id: variant.id } : {}),
          sku: variant.sku,
          title: variant.title,
          price: variant.price,
          ...(canViewCosts ? { costPrice: variant.costPrice } : {}),
          stockQuantity: variant.stockQuantity,
          trackInventory: variant.trackInventory,
          isActive: variant.isActive,
          sortOrder: variant.sortOrder,
          iphoneModelId: variant.iphoneModel?.id || null,
          attributes: (variant.attributes || []).map((item) => ({
            attributeCode: item.attributeCode,
            displayType: item.displayType,
            labelEn: item.labels?.en || item.label,
            labelAr: item.labels?.ar || '',
            swatchValue: item.swatchValue || null,
          })),
        });
      }
    }

    setForm({
      name: product.translations?.en?.name || product.name,
      nameAr: product.translations?.ar?.name || '',
      description: product.translations?.en?.description || '',
      descriptionAr: product.translations?.ar?.description || '',
      shortDescription: product.translations?.en?.shortDescription || '',
      sku: product.sku || '',
      slug: product.slug,
      categoryId: product.category?.id || '',
      subcategoryId: product.subcategory?.id || '',
      productType: product.productType || 'physical',
      price: String(product.price),
      originalPrice: product.originalPrice ?? '',
      costPrice: product.costPrice ?? '',
      stockQuantity: String(product.rawStockQuantity ?? product.stockQuantity),
      trackInventory: Boolean(product.trackInventory),
      allowBackorder: Boolean(product.allowBackorder),
      isCustomizable: Boolean(product.isCustomizable),
      isFeatured: Boolean(product.isFeatured),
      isNewArrival: Boolean(product.isNewArrival),
      isBestSeller: Boolean(product.isBestSeller),
      weightGrams: product.weightGrams ?? '',
      compatibleIphoneModelIds: (product.compatibleIphoneModels || []).map((model) => model.id),
      status: product.status,
      hasVariants: Boolean(product.hasVariants),
      enableColors: Boolean(product.hasVariants) && colorRows.length > 0,
      colorOptions: colorRows,
      showAdvancedVariants: nonColorVariants.length > 0,
      variantsJson: JSON.stringify(nonColorVariants, null, 2),
      images: product.images || [],
    });
  }

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function updateProductImageRole(image, role) {
    if (!editing) return;
    const result = await action.perform(
      () => role === 'primary'
        ? apiClient.patch(`/admin/products/${editing}/images/${image.id}/main`, {})
        : apiClient.patch(`/admin/products/${editing}/images/secondary`, { imageId: image.id }),
      role === 'primary' ? 'Primary image updated.' : 'Secondary image updated.'
    );
    if (result?.data?.images) {
      setForm((current) => current ? { ...current, images: result.data.images } : current);
      load();
    }
  }

  async function removeProductSecondaryImage() {
    if (!editing) return;
    const result = await action.perform(
      () => apiClient.patch(`/admin/products/${editing}/images/secondary`, { imageId: null }),
      'Secondary image removed.'
    );
    if (result?.data?.images) {
      setForm((current) => current ? { ...current, images: result.data.images } : current);
      load();
    }
  }

  async function deleteExistingColorImage(localKey, image) {
    if (!editing || !image?.id) return;
    if (!window.confirm('Delete this color image?')) return;
    const result = await action.perform(
      () => apiClient.delete(`/admin/products/${editing}/images/${image.id}`),
      'Color image deleted.'
    );
    if (result) {
      setForm((current) => {
        if (!current) return current;
        return {
          ...current,
          colorOptions: current.colorOptions.map((item) =>
            item.localKey === localKey
              ? { ...item, existingImages: item.existingImages.filter((img) => img.id !== image.id) }
              : item
          ),
        };
      });
      load();
    }
  }

  async function saveProduct(event) {
    event.preventDefault();
    action.setError('');
    let advancedVariants = [];
    if (form.hasVariants && form.showAdvancedVariants) {
      try {
        advancedVariants = JSON.parse(form.variantsJson || '[]');
        if (!Array.isArray(advancedVariants)) throw new Error('Variants must be a JSON array.');
      } catch {
        action.setError('Advanced variants must be valid JSON in an array format.');
        return;
      }
    }

    const colorVariants = [];
    const pendingImageUploads = [];
    if (form.enableColors) {
      if (form.colorOptions.length === 0) {
        action.setError('Add at least one color option or disable color options.');
        return;
      }
      for (let index = 0; index < form.colorOptions.length; index += 1) {
        const option = form.colorOptions[index];
        const colorName = option.name.trim();
        const hex = normalizeHexColor(option.hex);
        if (!colorName) {
          action.setError(`Color #${index + 1} requires a display name.`);
          return;
        }
        if (!hex) {
          action.setError(`Color "${colorName}" requires a valid HEX color (for example #000919).`);
          return;
        }
        const sku = option.sku.trim() || null;
        const variantPayload = {
          ...(option.id ? { id: option.id } : {}),
          sku,
          title: colorName,
          price: option.price === '' ? null : Number(option.price),
          stockQuantity: Math.max(0, Math.floor(Number(option.stockQuantity || 0))),
          trackInventory: Boolean(option.trackInventory),
          isActive: Boolean(option.isActive),
          sortOrder: index,
          iphoneModelId: option.iphoneModelId || null,
          attributes: [
            {
              attributeCode: 'color',
              attributeNameEn: 'Color',
              attributeNameAr: 'اللون',
              displayType: 'color',
              labelEn: colorName,
              ...(option.nameAr.trim() ? { labelAr: option.nameAr.trim() } : {}),
              swatchValue: hex,
              sortOrder: index,
            },
            ...(option.extraAttributes || []),
          ],
        };
        if (canViewCosts && option.costPrice !== undefined && option.costPrice !== '') {
          variantPayload.costPrice = Number(option.costPrice);
        }
        colorVariants.push(variantPayload);
        if (option.pendingFile) {
          pendingImageUploads.push({
            index,
            id: option.id,
            sku,
            title: colorName,
            file: option.pendingFile,
            replacedImages: option.existingImages || [],
          });
        }
      }
    }

    const useVariants = Boolean(form.enableColors) || (Boolean(form.hasVariants) && advancedVariants.length > 0);
    const combinedVariants = useVariants
      ? [...colorVariants, ...(form.showAdvancedVariants ? advancedVariants : [])]
      : [];

    const body = {
      sku: form.sku || null,
      slug: form.slug || undefined,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      subcategoryId: form.subcategoryId ? Number(form.subcategoryId) : null,
      productType: form.productType,
      price: Number(form.price),
      originalPrice: form.originalPrice === '' ? null : Number(form.originalPrice),
      stockQuantity: Number(form.stockQuantity || 0),
      trackInventory: Boolean(form.trackInventory),
      allowBackorder: Boolean(form.allowBackorder),
      isCustomizable: Boolean(form.isCustomizable),
      isFeatured: Boolean(form.isFeatured),
      isNewArrival: Boolean(form.isNewArrival),
      isBestSeller: Boolean(form.isBestSeller),
      weightGrams: form.weightGrams === '' ? null : Number(form.weightGrams),
      hasVariants: useVariants,
      status: form.status,
      translations: {
        en: { name: form.name, description: form.description || null, shortDescription: form.shortDescription || null },
        ...(form.nameAr || form.descriptionAr ? { ar: { ...(form.nameAr ? { name: form.nameAr } : {}), ...(form.descriptionAr ? { description: form.descriptionAr } : {}) } } : {}),
      },
      compatibleIphoneModelIds: form.compatibleIphoneModelIds,
      variants: combinedVariants,
    };
    if (canViewCosts && form.costPrice !== '') body.costPrice = Number(form.costPrice);

    const result = await action.perform(async () => {
      const response = editing
        ? await apiClient.put(`/admin/products/${editing}`, body)
        : await apiClient.post('/admin/products', body);
      const savedProduct = response?.data?.product;
      if (savedProduct && pendingImageUploads.length > 0) {
        const savedVariants = savedProduct.variants || [];
        for (const upload of pendingImageUploads) {
          const matchedVariant =
            (upload.id && savedVariants.find((v) => Number(v.id) === Number(upload.id))) ||
            (upload.sku && savedVariants.find((v) => v.sku === upload.sku)) ||
            savedVariants.find(
              (v) => v.isActive && v.sortOrder === upload.index && v.title === upload.title
            ) ||
            savedVariants.find((v) => v.isActive && v.title === upload.title);

          if (!matchedVariant) continue;
          const imageForm = new FormData();
          imageForm.append('images', upload.file);
          imageForm.append('variantId', String(matchedVariant.id));
          imageForm.append('altText', `${form.name} - ${upload.title}`);
          await apiClient.post(`/admin/products/${savedProduct.id}/images`, imageForm);

          for (const oldImage of upload.replacedImages) {
            await apiClient.delete(`/admin/products/${savedProduct.id}/images/${oldImage.id}`).catch(() => {});
          }
        }
      }
      return response;
    }, editing ? 'Product updated.' : 'Product created.');

    if (result) {
      setForm(null);
      setEditing(null);
      load();
    }
  }

  async function archiveProduct(product) {
    if (!window.confirm(`Archive “${product.name}”?`)) return;
    const result = await action.perform(
      () => apiClient.patch(`/admin/products/${product.id}/status`, { status: 'archived' }),
      'Product archived.'
    );
    if (result) load();
  }

  return (
    <>
      <PageHeading eyebrow="Catalog operations" title="Products" description="Create, edit, and archive your live catalog items." actions={canManage && <Button onClick={startCreate}><Plus size={16} />New product</Button>} />
      <StatusNotice error={action.error} success={action.success} />
      {form && <Panel title={editing ? 'Edit product' : 'Create product'} description="Products are stored in the database; no catalog data is hardcoded in the storefront." className="mb-6">
        <form onSubmit={saveProduct} className="space-y-4">
          <div className={fieldClass}>
            <TextField label="Product name (English)" required value={form.name} onChange={(event) => updateField('name', event.target.value)} />
            <TextField label="Product name (Arabic, optional)" value={form.nameAr} onChange={(event) => updateField('nameAr', event.target.value)} />
            <TextField label="SKU" value={form.sku} onChange={(event) => updateField('sku', event.target.value)} />
            <TextField label="URL slug" value={form.slug} onChange={(event) => updateField('slug', event.target.value)} />
            <SelectField label="Category" value={form.categoryId} onChange={(event) => updateField('categoryId', event.target.value)}><option value="">Uncategorized</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</SelectField>
            <SelectField label="Subcategory (optional)" value={form.subcategoryId} onChange={(event) => updateField('subcategoryId', event.target.value)}><option value="">No subcategory</option>{categories.filter((category) => category.parentId).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</SelectField>
            <TextField label="Product type" required value={form.productType} onChange={(event) => updateField('productType', event.target.value)} />
            <TextField label="Price" type="number" step="0.01" min="0" required value={form.price} onChange={(event) => updateField('price', event.target.value)} />
            <TextField label="Original / compare-at price (optional)" type="number" step="0.01" min="0" value={form.originalPrice} onChange={(event) => updateField('originalPrice', event.target.value)} />
            {canViewCosts && <TextField label="Private cost price" type="number" step="0.01" min="0" value={form.costPrice} onChange={(event) => updateField('costPrice', event.target.value)} />}
            {!form.enableColors && !form.hasVariants && <TextField label="Initial stock" type="number" step="1" min="0" value={form.stockQuantity} onChange={(event) => updateField('stockQuantity', event.target.value)} />}
            <TextField label="Weight (grams, optional)" type="number" step="1" min="0" value={form.weightGrams} onChange={(event) => updateField('weightGrams', event.target.value)} />
            <SelectField label="Status" value={form.status} onChange={(event) => updateField('status', event.target.value)}><option value="draft">Draft</option><option value="active">Active</option><option value="archived">Archived</option></SelectField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[['trackInventory', 'Track inventory'], ['allowBackorder', 'Allow backorders'], ['isCustomizable', 'Customer customization'], ['isFeatured', 'Featured product'], ['isNewArrival', 'New arrival'], ['isBestSeller', 'Best seller']].map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form[key]} onChange={(event) => updateField(key, event.target.checked)} className="accent-[#000919]" />{label}</label>)}
          </div>
          {iphoneModels.length > 0 && <fieldset className="rounded-xl border border-slate-100 p-4"><legend className="px-1 text-xs font-semibold text-slate-600">Compatible iPhone models (optional)</legend><div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">{iphoneModels.map((model) => <label key={model.id} className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={form.compatibleIphoneModelIds.includes(model.id)} onChange={(event) => updateField('compatibleIphoneModelIds', event.target.checked ? [...form.compatibleIphoneModelIds, model.id] : form.compatibleIphoneModelIds.filter((id) => id !== model.id))} className="accent-[#000919]" />{model.modelName}</label>)}</div></fieldset>}
          <div className={fieldClass}><label className="block space-y-1.5 text-xs font-semibold text-slate-600">Description (English)<textarea rows="4" value={form.description} onChange={(event) => updateField('description', event.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[#000919]" /></label><label className="block space-y-1.5 text-xs font-semibold text-slate-600">Description (Arabic, optional)<textarea rows="4" value={form.descriptionAr} onChange={(event) => updateField('descriptionAr', event.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[#000919]" /></label><TextField label="Short description" value={form.shortDescription} onChange={(event) => updateField('shortDescription', event.target.value)} /></div>
          <ProductColorManager
            enabled={form.enableColors}
            onToggleEnabled={(checked) => setForm((current) => ({ ...current, enableColors: checked, hasVariants: checked || current.showAdvancedVariants }))}
            colors={form.colorOptions}
            onChangeColors={(nextColors) => updateField('colorOptions', nextColors)}
            onDeleteExistingImage={deleteExistingColorImage}
            canViewCosts={canViewCosts}
            disabled={action.saving}
          />
          {editing && <Panel title="Product image roles" description="Choose different images from this product's existing image library. Uploads and image records are not duplicated." className="border-slate-200">
            <ProductImageRoleSelector
              images={form.images}
              onPrimary={(image) => updateProductImageRole(image, 'primary')}
              onSecondary={(image) => updateProductImageRole(image, 'secondary')}
              onRemoveSecondary={removeProductSecondaryImage}
              disabled={action.saving}
            />
          </Panel>}
          <details className="rounded-xl border border-slate-200 bg-white px-4 py-3" open={form.showAdvancedVariants} onToggle={(event) => updateField('showAdvancedVariants', event.currentTarget.open)}>
            <summary className="cursor-pointer text-xs font-semibold text-slate-600">Advanced non-color variants (JSON, optional)</summary>
            <div className="mt-3 space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={form.hasVariants} onChange={(event) => updateField('hasVariants', event.target.checked)} className="accent-[#000919]" />Enable custom variants JSON</label>
              {form.hasVariants && <label className="block space-y-1.5 text-xs font-semibold text-slate-600">Variant data (JSON array)<textarea rows="6" value={form.variantsJson} onChange={(event) => updateField('variantsJson', event.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs font-normal outline-none focus:border-[#000919]" /><span className="block font-normal text-slate-400">Used for non-color variants (e.g., Size or Material). Color options above are merged automatically.</span></label>}
            </div>
          </details>
          <div className="flex gap-2"><Button type="submit" disabled={action.saving}>{action.saving ? 'Saving…' : editing ? 'Save product' : 'Create product'}</Button><Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button></div>
        </form>
      </Panel>}
      <Panel title="Catalog" description={`${pagination?.total ?? products.length} products · prices and stock are loaded from the API`} action={<form onSubmit={(event) => { event.preventDefault(); setPage(1); load(); }} className="flex gap-2"><TextField aria-label="Search products" placeholder="Search products…" value={query} onChange={(event) => setQuery(event.target.value)} /><Button variant="secondary" type="submit"><Search size={15} />Search</Button></form>}>
        <DataTable loading={loading} rows={products} columns={[
          { key: 'name', label: 'Product', render: (row) => { const swatches = getProductColorSwatches(row, 'en'); return <span className="block font-semibold text-slate-900">{row.name}<span className="mt-1 block text-xs font-normal text-slate-400">{row.slug}</span>{swatches.length > 0 && <span className="mt-1.5 flex items-center gap-1">{swatches.slice(0, 6).map((swatch) => <span key={swatch.variantId} title={swatch.name} className="h-3 w-3 rounded-full border border-slate-300" style={{ backgroundColor: swatch.hex }} />)}{swatches.length > 6 && <span className="text-[10px] font-medium text-slate-500">+{swatches.length - 6}</span>}</span>}</span>; } },
          { key: 'sku', label: 'SKU', render: (row) => row.sku || '—' },
          { key: 'price', label: 'Price', render: (row) => money(row.price) },
          ...(canViewCosts ? [{ key: 'costPrice', label: 'Cost', render: (row) => row.costPrice === null ? '—' : money(row.costPrice) }] : []),
          { key: 'stockQuantity', label: 'Stock', render: (row) => row.hasVariants ? `${row.stockQuantity} across variants` : row.rawStockQuantity ?? row.stockQuantity },
          { key: 'status', label: 'Status', render: (row) => <span className={`rounded-full px-2.5 py-1 text-xs capitalize ${row.status === 'active' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{row.status}</span> },
          ...(canManage ? [{ key: 'actions', label: '', render: (row) => <div className="flex gap-1"><button aria-label={`Edit ${row.name}`} onClick={() => startEdit(row)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Edit3 size={15} /></button><button aria-label={`Archive ${row.name}`} onClick={() => archiveProduct(row)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={15} /></button></div> }] : []),
        ]} />
        <Pagination page={page} pagination={pagination} onChange={setPage} />
      </Panel>
    </>
  );
}

function MediaPage({ admin }) {
  const canManage = admin.roles.includes('super_admin') || admin.permissions.includes('products.manage');
  const [products, setProducts] = useState([]);
  const [productId, setProductId] = useState('');
  const [images, setImages] = useState([]);
  const [files, setFiles] = useState([]);
  const [altText, setAltText] = useState('');
  const [variantId, setVariantId] = useState('');
  const [loading, setLoading] = useState(true);
  const action = useAction();
  const selectedProduct = products.find((product) => String(product.id) === productId);
  const activeVariants = (selectedProduct?.variants || []).filter((variant) => variant.isActive);

  async function loadProducts() {
    setLoading(true);
    try {
      const response = await apiClient.get('/admin/products?page=1&limit=100&status=all');
      setProducts(response.data || []);
      if (!productId && response.data?.length) setProductId(String(response.data[0].id));
    } catch (error) {
      action.setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  const loadImages = useCallback(async () => {
    if (!productId) { setImages([]); return; }
    try {
      const response = await apiClient.get(`/admin/products/${productId}`);
      setImages(response.data.product.images || []);
    } catch (error) {
      action.setError(error.message);
    }
  }, [productId]);

  useEffect(() => { loadProducts(); }, []);
  useEffect(() => { setVariantId(''); loadImages(); }, [loadImages]);

  async function upload(event) {
    event.preventDefault();
    if (!files.length) { action.setError('Choose at least one image.'); return; }
    const body = new FormData();
    for (const file of files) body.append('images', file);
    if (altText) body.append('altText', altText);
    if (variantId) body.append('variantId', variantId);
    body.append('isMain', images.length === 0 ? 'true' : 'false');
    const result = await action.perform(() => apiClient.post(`/admin/products/${productId}/images`, body), `${files.length} image(s) uploaded.`);
    if (result) { setFiles([]); setAltText(''); setVariantId(''); loadImages(); }
  }

  async function setMain(image) {
    if (image.isSecondary) {
      action.setError('Choose a different image; primary and secondary images must not match.');
      return;
    }
    const result = await action.perform(() => apiClient.patch(`/admin/products/${productId}/images/${image.id}/main`, {}), 'Main image updated.');
    if (result) loadImages();
  }

  async function setSecondary(image) {
    const result = await action.perform(
      () => apiClient.patch(`/admin/products/${productId}/images/secondary`, { imageId: image.id }),
      'Secondary image updated.'
    );
    if (result) loadImages();
  }

  async function removeSecondary() {
    const result = await action.perform(
      () => apiClient.patch(`/admin/products/${productId}/images/secondary`, { imageId: null }),
      'Secondary image removed.'
    );
    if (result) loadImages();
  }

  async function removeImage(image) {
    if (!window.confirm('Delete this image?')) return;
    const result = await action.perform(() => apiClient.delete(`/admin/products/${productId}/images/${image.id}`), 'Image deleted.');
    if (result) loadImages();
  }

  return <>
    <PageHeading eyebrow="Product photography" title="Image library" description="Upload multiple verified product images, choose a primary image, and remove old assets." />
    <StatusNotice error={action.error} success={action.success} />
    <Panel title="Select a product" className="mb-6">
      {loading ? <LoadingState /> : <SelectField label="Product" value={productId} onChange={(event) => setProductId(event.target.value)}><option value="">Choose product…</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku || product.slug}</option>)}</SelectField>}
    </Panel>
    {productId && canManage && <Panel title="Upload images" description="JPEG, PNG, WebP, or GIF · upload limit follows server configuration" className="mb-6">
      <form onSubmit={upload} className={`grid gap-4 sm:items-end ${activeVariants.length > 0 ? 'sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]' : 'sm:grid-cols-[1fr_1fr_auto]'}`}>
        <label className="block space-y-1.5 text-xs font-semibold text-slate-600">Image files<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(event) => setFiles(Array.from(event.target.files || []))} className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal" /></label>
        {activeVariants.length > 0 && <SelectField label="Link to color/variant (optional)" value={variantId} onChange={(event) => setVariantId(event.target.value)}><option value="">General product image</option>{activeVariants.map((variant) => <option key={variant.id} value={variant.id}>{variant.title || variant.sku || `Variant #${variant.id}`}</option>)}</SelectField>}
        <TextField label="Alt text (optional)" value={altText} onChange={(event) => setAltText(event.target.value)} />
        <Button type="submit" disabled={action.saving}><Upload size={15} />{action.saving ? 'Uploading…' : 'Upload selected'}</Button>
      </form>
    </Panel>}
    {productId && <Panel title="Primary and secondary image roles" description="Set two different existing images; the secondary image appears on hover on desktop.">
      <ProductImageRoleSelector
        images={images.map((image) => {
          const linkedVariant = activeVariants.find((variant) => Number(variant.id) === Number(image.variantId));
          return linkedVariant && !image.altText
            ? { ...image, altText: `Color: ${linkedVariant.title || linkedVariant.sku}` }
            : image;
        })}
        onPrimary={setMain}
        onSecondary={setSecondary}
        onRemoveSecondary={removeSecondary}
        disabled={!canManage || action.saving}
      />
    </Panel>}
    <Panel title={selectedProduct ? `Images · ${selectedProduct.name}` : 'Product images'}>
      {!productId ? <EmptyState title="Choose a product" body="Select a catalog item to manage its images." /> : images.length === 0 ? <EmptyState title="No images yet" body="Upload one or more product images above." /> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{images.map((image) => { const linkedVariant = activeVariants.find((v) => Number(v.id) === Number(image.variantId)); return <article key={image.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="aspect-square bg-slate-100"><img src={imageHref(image.imagePath)} alt={image.altText || selectedProduct?.name || ''} className="h-full w-full object-cover" /></div><div className="flex items-center justify-between gap-2 p-3"><span className="truncate text-xs text-slate-500">{image.isMain ? 'Primary image' : linkedVariant ? `Color: ${linkedVariant.title || linkedVariant.sku}` : image.altText || 'Product image'}</span>{canManage && <div className="flex shrink-0 gap-1"><button title="Set as primary" onClick={() => setMain(image)} className="rounded-lg p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-800"><Check size={14} /></button><button title="Delete image" onClick={() => removeImage(image)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={14} /></button></div>}</div></article>; })}</div>}
    </Panel>
  </>;
}

function InventoryPage({ admin }) {
  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [form, setForm] = useState({ productId: '', variantId: '', quantityChange: '', movementType: 'purchase', reason: '' });
  const [loading, setLoading] = useState(true);
  const action = useAction();
  const canManage = admin.roles.includes('super_admin') || admin.permissions.includes('inventory.manage');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [inventoryResponse, movementResponse] = await Promise.all([
        apiClient.get(`/admin/inventory?page=${page}&limit=50`),
        apiClient.get('/admin/inventory/movements?page=1&limit=20'),
      ]);
      setItems(inventoryResponse.data || []);
      setPagination(inventoryResponse.meta?.pagination || null);
      setMovements(movementResponse.data || []);
    } catch (error) {
      action.setError(error.message);
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  async function adjust(event) {
    event.preventDefault();
    const result = await action.perform(() => apiClient.post('/admin/inventory/adjust', {
      productId: Number(form.productId),
      variantId: form.variantId ? Number(form.variantId) : null,
      quantityChange: Number(form.quantityChange),
      movementType: form.movementType,
      reason: form.reason,
    }, { headers: { 'Idempotency-Key': crypto.randomUUID() } }), 'Stock adjustment recorded.');
    if (result) { setForm({ ...form, quantityChange: '', reason: '' }); load(); }
  }

  return <>
    <PageHeading eyebrow="Stock control" title="Inventory" description="Current quantities and immutable stock movement history." />
    <StatusNotice error={action.error} success={action.success} />
    {canManage && <Panel title="Record stock adjustment" description="Use a positive quantity for received stock or a negative quantity for a reduction." className="mb-6">
      <form onSubmit={adjust} className="grid gap-3 md:grid-cols-6 md:items-end">
        <TextField label="Product ID" required type="number" min="1" value={form.productId} onChange={(event) => setForm({ ...form, productId: event.target.value })} />
        <TextField label="Variant ID (optional)" type="number" min="1" value={form.variantId} onChange={(event) => setForm({ ...form, variantId: event.target.value })} />
        <TextField label="Quantity change" required type="number" step="1" value={form.quantityChange} onChange={(event) => setForm({ ...form, quantityChange: event.target.value })} />
        <SelectField label="Movement" value={form.movementType} onChange={(event) => setForm({ ...form, movementType: event.target.value })}>{['purchase', 'manual_adjustment', 'return', 'damage'].map((type) => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}</SelectField>
        <TextField label="Reason" value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} />
        <Button type="submit" disabled={action.saving}>Adjust stock</Button>
      </form>
    </Panel>}
    <Panel title="On-hand inventory" className="mb-6">
      <DataTable loading={loading} rows={items} rowKey={(row) => `${row.productId}-${row.variantId || 0}`} empty={{ title: 'No inventory records' }} columns={[
        { key: 'productName', label: 'Product', render: (row) => <><span className="font-semibold text-slate-900">{row.productName}</span><span className="block text-xs text-slate-400">{row.sku || row.productSlug}{row.variantTitle ? ` · ${row.variantTitle}` : ''}</span></> },
        { key: 'stockQuantity', label: 'Available', render: (row) => <span className={`font-semibold ${row.stockQuantity <= 0 ? 'text-rose-700' : row.isLowStockAlert ? 'text-amber-700' : 'text-slate-900'}`}>{row.trackInventory ? row.stockQuantity : 'Not tracked'}</span> },
        { key: 'stock', label: 'Badge', render: (row) => row.stock?.badge || row.stock?.label || (row.stockQuantity <= 0 ? 'Out of stock' : 'In stock') },
        { key: 'productStatus', label: 'Product status', render: (row) => row.productStatus },
        { key: 'isLowStockAlert', label: 'Alert', render: (row) => row.isLowStockAlert ? <span className="text-amber-700">Low stock</span> : '—' },
      ]} />
      <Pagination page={page} pagination={pagination} onChange={setPage} />
    </Panel>
    <Panel title="Recent movements" description="A read-only ledger of inventory changes">
      <DataTable loading={false} rows={movements} columns={[
        { key: 'createdAt', label: 'Date', render: (row) => new Date(row.createdAt).toLocaleString() },
        { key: 'productName', label: 'Product', render: (row) => `${row.productName || row.productSlug}${row.variantTitle ? ` · ${row.variantTitle}` : ''}` },
        { key: 'movementType', label: 'Movement', render: (row) => row.movementType.replaceAll('_', ' ') },
        { key: 'quantityChange', label: 'Change', render: (row) => <span className={row.quantityChange < 0 ? 'text-rose-700' : 'text-emerald-800'}>{row.quantityChange > 0 ? '+' : ''}{row.quantityChange}</span> },
        { key: 'quantityAfter', label: 'After' },
        { key: 'reason', label: 'Reason', render: (row) => row.reason || '—' },
      ]} />
    </Panel>
  </>;
}

function OrdersPage({ admin }) {
  const canManage = admin.roles.includes('super_admin') || admin.permissions.includes('orders.manage');
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const action = useAction();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiClient.get(`/admin/orders?page=${page}&limit=30&status=${statusFilter}&search=${encodeURIComponent(query)}`);
      setOrders(result.data || []);
      setPagination(result.meta?.pagination || null);
    } catch (error) {
      action.setError(error.message);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, query]);
  useEffect(() => { load(); }, [load]);

  async function openOrder(order) {
    try {
      const result = await apiClient.get(`/admin/orders/${order.id}`);
      setSelected(result.data.order);
    } catch (error) {
      action.setError(error.message);
    }
  }

  async function updateStatus(status) {
    if (!selected) return;
    const result = await action.perform(() => apiClient.patch(`/admin/orders/${selected.id}/status`, { status }), 'Order status updated.');
    if (result) { setSelected(result.data.order); load(); }
  }

  async function saveNote(event) {
    event.preventDefault();
    if (!selected) return;
    const result = await action.perform(() => apiClient.patch(`/admin/orders/${selected.id}/notes`, { adminNote: selected.adminNote || '' }), 'Internal note saved.');
    if (result) setSelected(result.data.order);
  }

  return <>
    <PageHeading eyebrow="Fulfillment" title="Orders" description="Review guest and registered orders, handle payment status, and update fulfillment." />
    <StatusNotice error={action.error} success={action.success} />
    <div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
      <Panel title="Order queue" action={<div className="flex flex-wrap gap-2"><SelectField aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="all">All statuses</option>{['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'].map((status) => <option key={status} value={status}>{status}</option>)}</SelectField><TextField aria-label="Search orders" placeholder="Order or customer…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>}>
        <DataTable loading={loading} rows={orders} empty={{ title: 'No orders found', body: 'Try a different search or status filter.' }} columns={[
          { key: 'orderNumber', label: 'Order', render: (row) => <span className="font-semibold text-slate-900">{row.orderNumber}</span> },
          { key: 'customerName', label: 'Customer', render: (row) => row.customerName || 'Restricted' },
          { key: 'placedAt', label: 'Date', render: (row) => new Date(row.placedAt).toLocaleDateString() },
          { key: 'total', label: 'Total', render: (row) => money(row.total) },
          { key: 'orderStatus', label: 'Status', render: (row) => <span className="capitalize">{row.orderStatus}</span> },
          { key: 'actions', label: '', render: (row) => <Button variant="secondary" onClick={() => openOrder(row)}><Eye size={14} />Details</Button> },
        ]} />
        <Pagination page={page} pagination={pagination} onChange={setPage} />
      </Panel>
      <Panel title={selected ? `Order ${selected.orderNumber}` : 'Order details'} description={selected ? `Placed ${new Date(selected.placedAt).toLocaleString()}` : 'Select an order to view its items and history.'}>
        {!selected ? <EmptyState title="No order selected" /> : <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 text-sm">{selected.customerName && <div><p className="text-xs text-slate-400">Customer</p><p className="mt-1 font-medium">{selected.customerName}</p></div>}{selected.customerPhone && <div><p className="text-xs text-slate-400">Phone</p><p className="mt-1 font-medium">{selected.customerPhone}</p></div>}{selected.shippingAddress && <div className="col-span-2"><p className="text-xs text-slate-400">Delivery address</p><p className="mt-1 font-medium">{[selected.shippingAddress, selected.shippingArea, selected.shippingCity].filter(Boolean).join(', ')}</p></div>}<div><p className="text-xs text-slate-400">Total</p><p className="mt-1 font-semibold">{money(selected.total)}</p></div><div><p className="text-xs text-slate-400">Payment</p><p className="mt-1 capitalize">{selected.paymentMethodLabel} · {selected.paymentStatus}</p></div></div>
          <SelectField label="Fulfillment status" disabled={!canManage} value={selected.orderStatus} onChange={(event) => updateStatus(event.target.value)}>{['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'].map((status) => <option key={status} value={status}>{status}</option>)}</SelectField>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">{(selected.items || []).map((item) => { const color = item.selectedOptions?.color; return <div key={item.id} className="flex items-start justify-between gap-4 p-3 text-sm"><div className="min-w-0"><p className="font-semibold text-slate-800">{item.productName}{item.variantName ? ` · ${item.variantName}` : ''}</p>{color?.name && <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600">{color.hex && <span className="inline-block h-3 w-3 shrink-0 rounded-full border border-slate-300" style={{ backgroundColor: color.hex }} aria-hidden="true" />}<span>{color.name}</span></p>}<p className="mt-1 text-xs text-slate-500">Qty {item.quantity} · {item.sku || 'No SKU'}</p></div><div className="shrink-0 text-right"><p>{money(item.lineTotal)}</p>{item.costPrice !== undefined && <p className="text-xs text-slate-400">Cost {money(item.costPrice * item.quantity)}</p>}</div></div>; })}</div>
          {canManage && <form onSubmit={saveNote} className="space-y-2"><label className="block space-y-1 text-xs font-semibold text-slate-600">Internal note<textarea rows="3" value={selected.adminNote || ''} onChange={(event) => setSelected({ ...selected, adminNote: event.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal" /></label><Button type="submit" variant="secondary">Save internal note</Button></form>}
          <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Status history</p>{(selected.statusHistory || []).map((event) => <p key={event.id} className="border-l-2 border-emerald-200 py-1 pl-3 text-xs text-slate-600">{event.oldStatus || 'created'} → {event.newStatus} · {new Date(event.createdAt).toLocaleString()}</p>)}</div>
        </div>}
      </Panel>
    </div>
  </>;
}

function CustomersPage({ admin }) {
  const canManage = admin.roles.includes('super_admin') || admin.permissions.includes('customers.manage');
  const [customers, setCustomers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const action = useAction();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiClient.get(`/admin/customers?page=${page}&limit=30&q=${encodeURIComponent(query)}`);
      setCustomers(result.data || []);
      setPagination(result.meta?.pagination || null);
    } catch (error) { action.setError(error.message); }
    finally { setLoading(false); }
  }, [page, query]);
  useEffect(() => { load(); }, [load]);

  async function openCustomer(customer) {
    if (customer.source === 'guest') return;
    try {
      const result = await apiClient.get(`/admin/customers/${customer.id}`);
      setSelected(result.data.customer);
    } catch (error) { action.setError(error.message); }
  }

  async function toggleCustomer(customer) {
    const result = await action.perform(() => apiClient.patch(`/admin/customers/${customer.id}/status`, { isActive: !customer.isActive }), 'Customer status updated.');
    if (result) load();
  }

  return <>
    <PageHeading eyebrow="Customer service" title="Customers" description="Registered profiles and guest customers derived from real order records." />
    <StatusNotice error={action.error} success={action.success} />
    <div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
      <Panel title="Customer directory" action={<TextField aria-label="Search customers" placeholder="Name, email, phone…" value={query} onChange={(event) => setQuery(event.target.value)} />}>
        <DataTable loading={loading} rows={customers} empty={{ title: 'No customer records', body: 'Customer profiles and guest orders will appear here.' }} columns={[
          { key: 'fullName', label: 'Customer', render: (row) => <span className="font-semibold text-slate-900">{row.fullName}<span className="mt-1 block text-xs font-normal text-slate-400">{row.source === 'guest' ? 'Guest checkout' : row.email || row.phone}</span></span> },
          { key: 'phone', label: 'Phone' },
          { key: 'orderCount', label: 'Orders' },
          { key: 'totalSpent', label: 'Lifetime spend', render: (row) => money(row.totalSpent) },
          { key: 'isActive', label: 'Status', render: (row) => row.source === 'guest' ? 'Guest' : row.isActive ? 'Active' : 'Disabled' },
          { key: 'actions', label: '', render: (row) => <div className="flex gap-1">{row.source !== 'guest' && <Button variant="secondary" onClick={() => openCustomer(row)}><Eye size={14} />View</Button>}{row.source !== 'guest' && canManage && <Button variant="secondary" onClick={() => toggleCustomer(row)}>{row.isActive ? 'Disable' : 'Enable'}</Button>}</div> },
        ]} />
        <Pagination page={page} pagination={pagination} onChange={setPage} />
      </Panel>
      <Panel title={selected ? selected.fullName : 'Customer profile'} description={selected ? 'Private profile and order history' : 'Select a registered customer to view permitted profile details.'}>
        {!selected ? <EmptyState title="No customer selected" /> : <div className="space-y-5 text-sm"><div className="space-y-2"><p><span className="text-slate-400">Email:</span> {selected.email || '—'}</p><p><span className="text-slate-400">Phone:</span> {selected.phone}</p><p><span className="text-slate-400">Joined:</span> {new Date(selected.createdAt).toLocaleDateString()}</p></div><div><h3 className="mb-2 font-semibold">Saved addresses</h3>{selected.addresses.length ? selected.addresses.map((address) => <p key={address.id} className="mb-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{address.recipientName} · {address.phone}<br />{[address.streetAddress, address.area, address.city, address.country].filter(Boolean).join(', ')}</p>) : <p className="text-xs text-slate-500">No saved addresses.</p>}</div><div><h3 className="mb-2 font-semibold">Recent orders</h3>{selected.orders.map((order) => <p key={order.id} className="flex justify-between border-b border-slate-100 py-2 text-xs"><span>{order.orderNumber} · {order.orderStatus}</span><span>{money(order.total)}</span></p>)}</div></div>}
      </Panel>
    </div>
  </>;
}

function CatalogPage({ admin }) {
  const canManage = admin.roles.includes('super_admin') || admin.permissions.includes('products.manage');
  const [tab, setTab] = useState('categories');
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [productChoices, setProductChoices] = useState([]);
  const [productQuery, setProductQuery] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [productPagination, setProductPagination] = useState(null);
  const [productsLoading, setProductsLoading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const action = useAction();
  const uploadOrigin = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/+$/, '');
  const categoryThumbUrl = (path) => (!path ? '' : path.startsWith('http') ? path : `${uploadOrigin}${path}`);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiClient.get(tab === 'categories' ? '/admin/categories' : '/admin/collections');
      setRows(tab === 'categories' ? result.data.categories || [] : result.data.collections || []);
    } catch (error) { action.setError(error.message); }
    finally { setLoading(false); }
  }, [tab]);
  useEffect(() => { setForm(null); setEditing(null); load(); }, [load]);

  const loadProductChoices = useCallback(async () => {
    if (!assigning) return;
    setProductsLoading(true);
    try {
      const result = await apiClient.get(`/admin/products?page=${productPage}&limit=50&status=all&q=${encodeURIComponent(productQuery)}`);
      setProductChoices(result.data || []);
      setProductPagination(result.meta?.pagination || null);
    } catch (error) { action.setError(error.message); }
    finally { setProductsLoading(false); }
  }, [assigning, productPage, productQuery]);
  useEffect(() => { loadProductChoices(); }, [loadProductChoices]);

  function startCreate() {
    setEditing(null);
    setForm({
      name: '', nameAr: '', slug: '', parentId: '', isActive: true,
      collectionType: 'manual', imagePath: '', pendingImageFile: null,
      removeImage: false, rulesJson: '{}',
    });
  }

  function startEdit(row) {
    setEditing(row.id);
    setForm({
      name: row.translations?.en?.name || row.name,
      nameAr: row.translations?.ar?.name || '',
      slug: row.slug,
      parentId: row.parentId || '',
      isActive: row.isActive,
      collectionType: row.collectionType || 'manual',
      imagePath: row.imagePath || '',
      pendingImageFile: null,
      removeImage: false,
      rulesJson: JSON.stringify(row.rules || {}, null, 2),
    });
  }

  async function save(event) {
    event.preventDefault();
    let rules = null;
    if (tab === 'collections' && form.collectionType === 'automatic') {
      try {
        rules = JSON.parse(form.rulesJson || '{}');
        if (!rules || Array.isArray(rules) || typeof rules !== 'object') throw new Error('Rules must be an object.');
      } catch {
        action.setError('Automatic collection rules must be a valid JSON object.');
        return;
      }
    }
    const body = {
      slug: form.slug || undefined,
      isActive: form.isActive,
      translations: { en: { name: form.name }, ...(form.nameAr ? { ar: { name: form.nameAr } } : {}) },
    };
    const endpoint = tab === 'categories' ? '/admin/categories' : '/admin/collections';
    if (tab === 'categories') {
      body.parentId = form.parentId ? Number(form.parentId) : null;
      if (!form.pendingImageFile && !form.removeImage && form.imagePath) {
        body.imagePath = form.imagePath;
      }
    } else {
      body.imagePath = form.imagePath || null;
      body.collectionType = form.collectionType;
      body.rules = rules;
    }

    const result = await action.perform(async () => {
      const response = editing
        ? await apiClient.put(`${endpoint}/${editing}`, body)
        : await apiClient.post(endpoint, body);

      if (tab === 'categories') {
        const savedId = response?.data?.category?.id || editing;
        if (savedId && form.pendingImageFile) {
          setImageUploading(true);
          try {
            const imageData = new FormData();
            imageData.append('image', form.pendingImageFile);
            await apiClient.post(`/admin/categories/${savedId}/image`, imageData);
          } catch (uploadError) {
            throw new Error(
              `Category saved, but image upload failed: ${uploadError.message}. Open Edit to try uploading the image again.`
            );
          } finally {
            setImageUploading(false);
          }
        } else if (savedId && editing && form.removeImage && form.imagePath) {
          setImageUploading(true);
          try {
            await apiClient.delete(`/admin/categories/${savedId}/image`);
          } finally {
            setImageUploading(false);
          }
        }
      }
      return response;
    }, editing ? 'Record updated.' : 'Record created.');

    if (result) {
      setForm(null);
      setEditing(null);
      load();
    } else {
      load();
    }
  }

  function startProductAssignment(collection) {
    setAssigning(collection);
    setSelectedProductIds(collection.productIds || []);
    setProductQuery('');
    setProductPage(1);
  }

  async function saveProductAssignment() {
    const result = await action.perform(
      () => apiClient.put(`/admin/collections/${assigning.id}/products`, { productIds: selectedProductIds }),
      'Collection products updated.'
    );
    if (result) {
      setAssigning(null);
      load();
    }
  }

  async function remove(row) {
    if (!window.confirm(`Remove “${row.name}”?`)) return;
    const endpoint = tab === 'categories' ? `/admin/categories/${row.id}` : `/admin/collections/${row.id}`;
    const result = await action.perform(() => apiClient.delete(endpoint), 'Record removed or safely deactivated.');
    if (result) load();
  }

  return <>
    <PageHeading eyebrow="Store taxonomy" title="Categories & collections" description="Organize products with editable categories, subcategories, and curated collections." actions={canManage && <Button onClick={startCreate}><Plus size={16} />New {tab === 'categories' ? 'category' : 'collection'}</Button>} />
    <StatusNotice error={action.error} success={action.success} />
    <div className="mb-5 flex gap-2">{['categories', 'collections'].map((name) => <button key={name} onClick={() => { setTab(name); setAssigning(null); }} className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize transition ${tab === name ? 'bg-[#000919] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-[#000919]/40'}`}>{name}</button>)}</div>
    {form && <Panel title={editing ? `Edit ${tab === 'categories' ? 'category' : 'collection'}` : `Create ${tab === 'categories' ? 'category' : 'collection'}`} className="mb-6"><form onSubmit={save} className="space-y-4"><div className={fieldClass}><TextField label="English name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /><TextField label="Arabic name" value={form.nameAr} onChange={(event) => setForm({ ...form, nameAr: event.target.value })} /><TextField label="Slug (optional)" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} />{tab === 'categories' ? <SelectField label="Parent category" value={form.parentId} onChange={(event) => setForm({ ...form, parentId: event.target.value })}><option value="">Top-level category</option>{rows.filter((row) => !row.parentId && row.id !== editing).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</SelectField> : <SelectField label="Collection type" value={form.collectionType} onChange={(event) => setForm({ ...form, collectionType: event.target.value })}><option value="manual">Manual</option><option value="automatic">Automatic</option></SelectField>}{tab === 'collections' && <TextField label="Image path (optional)" value={form.imagePath} onChange={(event) => setForm({ ...form, imagePath: event.target.value })} />}</div>{tab === 'categories' && <CategoryImageUploadField existingImagePath={form.imagePath} pendingFile={form.pendingImageFile} markedForRemoval={form.removeImage} uploading={imageUploading} disabled={action.saving} onSelectFile={(file) => setForm((current) => ({ ...current, pendingImageFile: file, removeImage: false }))} onRemoveImage={() => setForm((current) => current.pendingImageFile ? { ...current, pendingImageFile: null } : { ...current, removeImage: true })} />}{tab === 'collections' && form.collectionType === 'automatic' && <label className="block space-y-1.5 text-xs font-semibold text-slate-600">Automatic collection rules<textarea rows="5" value={form.rulesJson} onChange={(event) => setForm({ ...form, rulesJson: event.target.value })} className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs font-normal outline-none focus:border-[#000919]" /><span className="block font-normal text-slate-400">Enter a JSON object using the catalog filters, such as category, productType, featured, minPrice, or maxPrice.</span></label>}<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="accent-[#000919]" />Active</label><div className="flex gap-2"><Button type="submit" disabled={action.saving || imageUploading}>{action.saving || imageUploading ? 'Saving…' : editing ? 'Save changes' : 'Create'}</Button><Button type="button" variant="secondary" disabled={action.saving || imageUploading} onClick={() => setForm(null)}>Cancel</Button></div></form></Panel>}
    {assigning && <Panel title={`Products · ${assigning.name}`} description="Choose the products included in this manual collection." className="mb-6" action={<Button variant="secondary" onClick={() => setAssigning(null)}>Close</Button>}>
      <div className="mb-4"><TextField aria-label="Search collection products" placeholder="Search products…" value={productQuery} onChange={(event) => { setProductQuery(event.target.value); setProductPage(1); }} /></div>
      {productsLoading ? <LoadingState /> : <div className="max-h-80 space-y-2 overflow-y-auto">{productChoices.map((product) => <label key={product.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 text-sm"><input type="checkbox" checked={selectedProductIds.includes(product.id)} onChange={(event) => setSelectedProductIds((current) => event.target.checked ? [...current, product.id] : current.filter((id) => id !== product.id))} className="accent-[#000919]" /><span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-800">{product.name}</span><span className="block text-xs text-slate-400">{product.sku || product.slug} · {product.status}</span></span></label>)}{productChoices.length === 0 && <EmptyState title="No products found" body="Try another search term." />}</div>}
      <p className="mt-3 text-xs text-slate-500">{selectedProductIds.length} products selected</p>
      <Pagination page={productPage} pagination={productPagination} onChange={setProductPage} />
      <div className="mt-4 flex gap-2"><Button onClick={saveProductAssignment} disabled={action.saving}>{action.saving ? 'Saving…' : 'Save product selection'}</Button><Button variant="secondary" onClick={() => setAssigning(null)}>Cancel</Button></div>
    </Panel>}
    <Panel title={tab === 'categories' ? 'All categories' : 'All collections'}>
      <DataTable loading={loading} rows={rows} columns={[
        { key: 'name', label: 'Name', render: (row) => <div className="flex items-center gap-3">{tab === 'categories' && (row.imagePath ? <img src={categoryThumbUrl(row.imagePath)} alt={row.name} className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover" /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-400">—</span>)}<div><span className="font-semibold text-slate-900">{row.name}</span><span className="block text-xs text-slate-400">{row.slug}</span></div></div> },
        { key: 'parentId', label: 'Type', render: (row) => tab === 'categories' ? (row.parentId ? 'Subcategory' : 'Category') : row.collectionType },
        { key: 'productCount', label: 'Products' },
        { key: 'isActive', label: 'Status', render: (row) => row.isActive ? 'Active' : 'Inactive' },
        ...(canManage ? [{ key: 'actions', label: '', render: (row) => <div className="flex flex-wrap gap-1">{tab === 'collections' && row.collectionType === 'manual' && <Button variant="secondary" onClick={() => startProductAssignment(row)}>Products</Button>}<button aria-label={`Edit ${row.name}`} onClick={() => startEdit(row)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Edit3 size={15} /></button><button aria-label={`Delete ${row.name}`} onClick={() => remove(row)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={15} /></button></div> }] : []),
      ]} />
    </Panel>
  </>;
}

function CouponsPage() {
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const action = useAction();
  const load = useCallback(async () => {
    setLoading(true);
    try { const result = await apiClient.get('/admin/coupons'); setCoupons(result.data.coupons || []); }
    catch (error) { action.setError(error.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  function startCreate() {
    setEditing(null);
    setForm({ code: '', description: '', discountType: 'percentage', discountValue: '', minimumOrderAmount: '0', maximumDiscountAmount: '', usageLimit: '', usagePerCustomer: '', startsAt: '', expiresAt: '', isActive: true });
  }
  function startEdit(coupon) {
    setEditing(coupon.id);
    setForm({ code: coupon.code, description: coupon.description || '', discountType: coupon.discountType, discountValue: coupon.discountValue, minimumOrderAmount: coupon.minimumOrderAmount, maximumDiscountAmount: coupon.maximumDiscountAmount ?? '', usageLimit: coupon.usageLimit ?? '', usagePerCustomer: coupon.usagePerCustomer ?? '', startsAt: coupon.startsAt ? new Date(coupon.startsAt).toISOString().slice(0, 16) : '', expiresAt: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString().slice(0, 16) : '', isActive: coupon.isActive });
  }
  function couponBody() {
    return {
      code: form.code,
      description: form.description || null,
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      minimumOrderAmount: Number(form.minimumOrderAmount || 0),
      maximumDiscountAmount: form.maximumDiscountAmount === '' ? null : Number(form.maximumDiscountAmount),
      usageLimit: form.usageLimit === '' ? null : Number(form.usageLimit),
      usagePerCustomer: form.usagePerCustomer === '' ? null : Number(form.usagePerCustomer),
      startsAt: form.startsAt || null,
      expiresAt: form.expiresAt || null,
      isActive: form.isActive,
    };
  }
  async function save(event) {
    event.preventDefault();
    const result = await action.perform(() => editing ? apiClient.put(`/admin/coupons/${editing}`, couponBody()) : apiClient.post('/admin/coupons', couponBody()), editing ? 'Coupon updated.' : 'Coupon created.');
    if (result) { setForm(null); load(); }
  }
  async function remove(coupon) {
    if (!window.confirm(`Delete or deactivate coupon ${coupon.code}?`)) return;
    const result = await action.perform(() => apiClient.delete(`/admin/coupons/${coupon.id}`), 'Coupon removed or deactivated.');
    if (result) load();
  }

  return <>
    <PageHeading eyebrow="Promotions" title="Coupons" description="Manage discount codes and usage limits. The checkout service validates every code and calculates its value server-side." actions={<Button onClick={startCreate}><Plus size={16} />New coupon</Button>} />
    <StatusNotice error={action.error} success={action.success} />
    {form && <Panel title={editing ? 'Edit coupon' : 'Create coupon'} className="mb-6"><form onSubmit={save} className="space-y-4"><div className={fieldClass}><TextField label="Coupon code" required value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} /><TextField label="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /><SelectField label="Discount type" value={form.discountType} onChange={(event) => setForm({ ...form, discountType: event.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></SelectField><TextField label={form.discountType === 'percentage' ? 'Percentage (max 100)' : 'Discount amount'} type="number" min="0.01" max={form.discountType === 'percentage' ? '100' : undefined} step="0.01" required value={form.discountValue} onChange={(event) => setForm({ ...form, discountValue: event.target.value })} /><TextField label="Minimum order amount" type="number" min="0" step="0.01" value={form.minimumOrderAmount} onChange={(event) => setForm({ ...form, minimumOrderAmount: event.target.value })} /><TextField label="Maximum discount (optional)" type="number" min="0.01" step="0.01" value={form.maximumDiscountAmount} onChange={(event) => setForm({ ...form, maximumDiscountAmount: event.target.value })} /><TextField label="Total usage limit" type="number" min="1" value={form.usageLimit} onChange={(event) => setForm({ ...form, usageLimit: event.target.value })} /><TextField label="Per-customer usage limit" type="number" min="1" value={form.usagePerCustomer} onChange={(event) => setForm({ ...form, usagePerCustomer: event.target.value })} /><TextField label="Starts at" type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /><TextField label="Expires at" type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="accent-emerald-800" />Active</label><div className="flex gap-2"><Button type="submit" disabled={action.saving}>{editing ? 'Save coupon' : 'Create coupon'}</Button><Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button></div></form></Panel>}
    <Panel title="Promotion codes"><DataTable loading={loading} rows={coupons} columns={[
      { key: 'code', label: 'Code', render: (row) => <span className="font-semibold text-slate-900">{row.code}</span> },
      { key: 'discountValue', label: 'Discount', render: (row) => row.discountType === 'percentage' ? `${row.discountValue}%` : money(row.discountValue) },
      { key: 'minimumOrderAmount', label: 'Minimum', render: (row) => money(row.minimumOrderAmount) },
      { key: 'redemptionCount', label: 'Redemptions', render: (row) => `${row.redemptionCount}${row.usageLimit ? ` / ${row.usageLimit}` : ''}` },
      { key: 'expiresAt', label: 'Expires', render: (row) => row.expiresAt ? new Date(row.expiresAt).toLocaleDateString() : 'No expiry' },
      { key: 'isActive', label: 'Status', render: (row) => row.isActive ? 'Active' : 'Inactive' },
      { key: 'actions', label: '', render: (row) => <div className="flex gap-1"><button aria-label={`Edit coupon ${row.code}`} onClick={() => startEdit(row)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Edit3 size={15} /></button><button aria-label={`Delete coupon ${row.code}`} onClick={() => remove(row)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={15} /></button></div> },
    ]} /></Panel>
  </>;
}

function ModelsPage({ admin }) {
  const canManage = admin.roles.includes('super_admin') || admin.permissions.includes('products.manage');
  const [models, setModels] = useState([]);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const action = useAction();
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await apiClient.get('/admin/iphone-models'); setModels(response.data.models || []); }
    catch (error) { action.setError(error.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(event) {
    event.preventDefault();
    const body = { generation: Number(form.generation), modelName: form.modelName, slug: form.slug || undefined, sortOrder: Number(form.sortOrder || 0), isActive: form.isActive };
    const result = await action.perform(() => editing ? apiClient.put(`/admin/iphone-models/${editing}`, body) : apiClient.post('/admin/iphone-models', body), editing ? 'Model updated.' : 'Model created.');
    if (result) { setForm(null); load(); }
  }
  async function remove(model) {
    if (!window.confirm(`Remove ${model.modelName}? Linked models will be safely deactivated.`)) return;
    const result = await action.perform(() => apiClient.delete(`/admin/iphone-models/${model.id}`), 'Model removed or deactivated.');
    if (result) load();
  }

  return <>
    <PageHeading eyebrow="Compatibility catalog" title="iPhone models" description="Maintain the database-backed model list used by compatible products." actions={canManage && <Button onClick={() => { setEditing(null); setForm({ generation: '', modelName: '', slug: '', sortOrder: '0', isActive: true }); }}><Plus size={16} />Add model</Button>} />
    <StatusNotice error={action.error} success={action.success} />
    {form && <Panel title={editing ? 'Edit model' : 'Add model'} className="mb-6"><form onSubmit={save} className="space-y-4"><div className={fieldClass}><TextField label="Generation" type="number" min="1" required value={form.generation} onChange={(event) => setForm({ ...form, generation: event.target.value })} /><TextField label="Model name" required value={form.modelName} onChange={(event) => setForm({ ...form, modelName: event.target.value })} /><TextField label="Slug (optional)" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} /><TextField label="Sort order" type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="accent-emerald-800" />Active</label><div className="flex gap-2"><Button type="submit">Save model</Button><Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button></div></form></Panel>}
    <Panel title="Compatibility models"><DataTable loading={loading} rows={models} columns={[
      { key: 'modelName', label: 'Model', render: (row) => <span className="font-semibold text-slate-900">{row.modelName}</span> },
      { key: 'generation', label: 'Generation' },
      { key: 'slug', label: 'Slug' },
      { key: 'productCount', label: 'Linked products' },
      { key: 'isActive', label: 'Status', render: (row) => row.isActive ? 'Active' : 'Inactive' },
      ...(canManage ? [{ key: 'actions', label: '', render: (row) => <div className="flex gap-1"><button aria-label={`Edit ${row.modelName}`} onClick={() => { setEditing(row.id); setForm({ ...row }); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Edit3 size={15} /></button><button aria-label={`Delete ${row.modelName}`} onClick={() => remove(row)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={15} /></button></div> }] : []),
    ]} /></Panel>
  </>;
}

function SettingsPage() {
  const managedKeys = new Set([
    'default_delivery_fee',
    'branding_logo_desktop_path',
    'branding_logo_mobile_path',
    'branding_logo_width',
    'branding_logo_height',
    'announcement_messages',
    'pickup_enabled',
    'pickup_location',
    'pickup_ready_time',
  ]);
  const [settings, setSettings] = useState([]);
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(true);
  const action = useAction();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiClient.get('/admin/settings');
      setSettings(response.data.settings || []);
      setValues(Object.fromEntries((response.data.settings || []).map((setting) => [setting.key, setting.value])));
    } catch (error) { action.setError(error.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    const updates = {};
    for (const setting of settings.filter((entry) => !managedKeys.has(entry.key))) {
      if (setting.valueType === 'json' && typeof values[setting.key] === 'string') {
        try { updates[setting.key] = JSON.parse(values[setting.key]); }
        catch { action.setError(`Invalid JSON for ${setting.key}.`); return; }
      } else if (setting.valueType === 'number') updates[setting.key] = Number(values[setting.key]);
      else if (setting.valueType === 'boolean') updates[setting.key] = Boolean(values[setting.key]);
      else updates[setting.key] = String(values[setting.key] ?? '');
    }
    const result = await action.perform(() => apiClient.put('/admin/settings', { settings: updates }), 'Store settings saved.');
    if (result) load();
  }

  return <>
    <PageHeading eyebrow="Configuration" title="Store settings" description="Edit the existing database-backed store settings. Private settings remain restricted by the API." actions={<Button onClick={save} disabled={loading || action.saving}>Save all settings</Button>} />
    <StatusNotice error={action.error} success={action.success} />
    <HomepageBannerSettings />
    <StoreBrandingSettings settings={settings} />
    <ShippingSettings />
    <Panel title="Settings" description="Changes are logged to the administrator audit trail.">
      {loading ? <LoadingState /> : settings.filter((setting) => !managedKeys.has(setting.key)).length === 0 ? <EmptyState title="No additional settings returned" /> : <div className="grid gap-4 md:grid-cols-2">{settings.filter((setting) => !managedKeys.has(setting.key)).map((setting) => <div key={setting.key} className="rounded-xl border border-slate-100 p-4"><div className="mb-3 flex items-start justify-between gap-3"><div><p className="font-mono text-xs font-semibold text-slate-800">{setting.key}</p><p className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">{setting.valueType}{setting.isPublic ? ' · public' : ' · private'}</p></div></div>{setting.valueType === 'boolean' ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(values[setting.key])} onChange={(event) => setValues({ ...values, [setting.key]: event.target.checked })} className="accent-emerald-800" />Enabled</label> : setting.valueType === 'json' ? <textarea rows="4" value={typeof values[setting.key] === 'string' ? values[setting.key] : JSON.stringify(values[setting.key] ?? null, null, 2)} onChange={(event) => setValues({ ...values, [setting.key]: event.target.value })} className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs" /> : <TextField aria-label={setting.key} type={setting.valueType === 'number' ? 'number' : 'text'} value={values[setting.key] ?? ''} onChange={(event) => setValues({ ...values, [setting.key]: event.target.value })} />}</div>)}</div>}
    </Panel>
  </>;
}

function AccessPage({ admin }) {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [userForm, setUserForm] = useState(null);
  const [roleForm, setRoleForm] = useState(null);
  const [tab, setTab] = useState('users');
  const [loading, setLoading] = useState(true);
  const action = useAction();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [userResult, roleResult] = await Promise.all([
        apiClient.get('/admin/access/users?page=1&limit=100'),
        apiClient.get('/admin/access/roles'),
      ]);
      setUsers(userResult.data || []);
      setRoles(roleResult.data.roles || []);
      setPermissions(roleResult.data.permissions || []);
    } catch (error) { action.setError(error.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function saveUser(event) {
    event.preventDefault();
    const body = { fullName: userForm.fullName, email: userForm.email, roleIds: userForm.roleIds, isActive: userForm.isActive };
    if (userForm.password) body.password = userForm.password;
    const result = await action.perform(() => userForm.id ? apiClient.patch(`/admin/access/users/${userForm.id}`, body) : apiClient.post('/admin/access/users', body), userForm.id ? 'Administrator updated.' : 'Administrator created.');
    if (result) { setUserForm(null); load(); }
  }

  async function saveRole(event) {
    event.preventDefault();
    const result = await action.perform(() => roleForm.id
      ? apiClient.put(`/admin/access/roles/${roleForm.id}/permissions`, { permissionIds: roleForm.permissionIds })
      : apiClient.post('/admin/access/roles', { key: roleForm.key, name: roleForm.name, description: roleForm.description, permissionIds: roleForm.permissionIds }), roleForm.id ? 'Role permissions updated.' : 'Role created.');
    if (result) { setRoleForm(null); load(); }
  }

  async function toggleUser(user) {
    const result = await action.perform(() => apiClient.patch(`/admin/access/users/${user.id}`, { isActive: !user.isActive }), 'Administrator status updated.');
    if (result) load();
  }

  return <>
    <PageHeading eyebrow="Identity & access" title="Team & permissions" description="Manage administrator accounts and role permissions. New accounts require a unique password chosen by the authorized administrator." actions={<Button onClick={() => { setTab('users'); setUserForm({ fullName: '', email: '', password: '', roleIds: [], isActive: true }); }}><Plus size={16} />Add admin</Button>} />
    <StatusNotice error={action.error} success={action.success} />
    <div className="mb-5 flex gap-2">{['users', 'roles'].map((name) => <button key={name} onClick={() => setTab(name)} className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize ${tab === name ? 'bg-emerald-950 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>{name}</button>)}</div>
    {userForm && <Panel title={userForm.id ? 'Edit administrator' : 'Create administrator'} className="mb-6"><form onSubmit={saveUser} className="space-y-4"><div className={fieldClass}><TextField label="Full name" required value={userForm.fullName} onChange={(event) => setUserForm({ ...userForm, fullName: event.target.value })} /><TextField label="Email" type="email" required value={userForm.email} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} /><TextField label={userForm.id ? 'Set new password (optional)' : 'Initial password'} type="password" minLength="12" required={!userForm.id} value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} /></div><div><p className="mb-2 text-xs font-semibold text-slate-600">Assigned roles</p><div className="grid gap-2 sm:grid-cols-2">{roles.map((role) => <label key={role.id} className="flex items-center gap-2 rounded-lg border border-slate-100 p-2.5 text-sm"><input type="checkbox" checked={userForm.roleIds.includes(role.id)} onChange={(event) => setUserForm({ ...userForm, roleIds: event.target.checked ? [...userForm.roleIds, role.id] : userForm.roleIds.filter((id) => id !== role.id) })} className="accent-emerald-800" />{role.name}</label>)}</div></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={userForm.isActive} onChange={(event) => setUserForm({ ...userForm, isActive: event.target.checked })} className="accent-emerald-800" />Account active</label><div className="flex gap-2"><Button type="submit" disabled={action.saving}>{userForm.id ? 'Save admin' : 'Create admin'}</Button><Button type="button" variant="secondary" onClick={() => setUserForm(null)}>Cancel</Button></div></form></Panel>}
    {roleForm && <Panel title={roleForm.id ? `Permissions · ${roleForm.name}` : 'Create role'} className="mb-6"><form onSubmit={saveRole} className="space-y-4">{!roleForm.id && <div className={fieldClass}><TextField label="Role key" required value={roleForm.key} onChange={(event) => setRoleForm({ ...roleForm, key: event.target.value })} /><TextField label="Role name" required value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} /><TextField label="Description" value={roleForm.description} onChange={(event) => setRoleForm({ ...roleForm, description: event.target.value })} /></div>}<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{permissions.map((permission) => <label key={permission.id} className="flex items-center gap-2 rounded-lg border border-slate-100 p-2.5 text-xs"><input type="checkbox" checked={roleForm.permissionIds.includes(permission.id)} disabled={roleForm.key === 'super_admin'} onChange={(event) => setRoleForm({ ...roleForm, permissionIds: event.target.checked ? [...roleForm.permissionIds, permission.id] : roleForm.permissionIds.filter((id) => id !== permission.id) })} className="accent-emerald-800" />{permission.key}</label>)}</div><div className="flex gap-2"><Button type="submit">{roleForm.id ? 'Save permissions' : 'Create role'}</Button><Button type="button" variant="secondary" onClick={() => setRoleForm(null)}>Cancel</Button></div></form></Panel>}
    {tab === 'users' ? <Panel title="Administrator accounts"><DataTable loading={loading} rows={users} columns={[
      { key: 'fullName', label: 'Administrator', render: (row) => <><span className="font-semibold text-slate-900">{row.fullName}</span><span className="block text-xs text-slate-400">{row.email}</span></> },
      { key: 'roles', label: 'Roles', render: (row) => row.roles.map((role) => role.name).join(', ') || 'No role' },
      { key: 'lastLoginAt', label: 'Last sign in', render: (row) => row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString() : 'Never' },
      { key: 'isActive', label: 'Status', render: (row) => row.isActive ? 'Active' : 'Disabled' },
      { key: 'actions', label: '', render: (row) => <div className="flex gap-1"><button aria-label={`Edit ${row.fullName}`} onClick={() => setUserForm({ id: row.id, fullName: row.fullName, email: row.email, password: '', roleIds: row.roles.map((role) => role.id), isActive: row.isActive })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Edit3 size={15} /></button>{row.id !== admin.id && <Button variant="secondary" onClick={() => toggleUser(row)}>{row.isActive ? 'Disable' : 'Enable'}</Button>}</div> },
    ]} /></Panel> : <Panel title="Roles and permissions" action={<Button onClick={() => setRoleForm({ key: '', name: '', description: '', permissionIds: [] })}><Plus size={15} />New role</Button>}><DataTable loading={loading} rows={roles} columns={[
      { key: 'name', label: 'Role', render: (row) => <><span className="font-semibold text-slate-900">{row.name}</span><span className="block font-mono text-[10px] text-slate-400">{row.key}</span></> },
      { key: 'description', label: 'Description', render: (row) => row.description || '—' },
      { key: 'permissions', label: 'Permissions', render: (row) => `${row.permissions.length} assigned` },
      { key: 'actions', label: '', render: (row) => <Button variant="secondary" disabled={row.key === 'super_admin'} onClick={() => setRoleForm({ id: row.id, key: row.key, name: row.name, permissionIds: row.permissions.map((permission) => permission.id) })}><Edit3 size={14} />Permissions</Button> },
    ]} /></Panel>}
  </>;
}

export function AdminManagementPage({ section, admin }) {
  switch (section) {
    case 'products': return <ProductsPage admin={admin} />;
    case 'media': return <MediaPage admin={admin} />;
    case 'inventory': return <InventoryPage admin={admin} />;
    case 'orders': return <OrdersPage admin={admin} />;
    case 'customers': return <CustomersPage admin={admin} />;
    case 'catalog': return <CatalogPage admin={admin} />;
    case 'coupons': return <CouponsPage />;
    case 'models': return <ModelsPage admin={admin} />;
    case 'settings': return <SettingsPage />;
    case 'access': return <AccessPage admin={admin} />;
    default: return <EmptyState title="Section not found" />;
  }
}
