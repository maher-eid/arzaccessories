export const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizeHexColor(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!HEX_COLOR_PATTERN.test(trimmed)) return null;
  if (trimmed.length === 4) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function isLightColor(hex) {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return false;
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.78;
}

export function getColorAttribute(variant) {
  if (!variant || !Array.isArray(variant.attributes)) return null;
  return (
    variant.attributes.find(
      (attr) =>
        attr.attributeCode === 'color' ||
        attr.displayType === 'color'
    ) || null
  );
}

export function getVariantColor(variant, language = 'en') {
  const colorAttr = getColorAttribute(variant);
  if (!colorAttr) return null;
  const hex = normalizeHexColor(colorAttr.swatchValue);
  if (!hex) return null;
  const name =
    colorAttr.labels?.[language] ||
    colorAttr.label ||
    colorAttr.labels?.en ||
    variant.title ||
    colorAttr.valueCode ||
    '';
  return {
    name,
    nameEn: colorAttr.labels?.en || colorAttr.label || variant.title || '',
    nameAr: colorAttr.labels?.ar || '',
    valueCode: colorAttr.valueCode || '',
    hex,
  };
}

export function getVariantImage(product, variant) {
  if (!product) return null;
  if (variant) {
    if (variant.imagePath) return variant.imagePath;
    if (Array.isArray(variant.images) && variant.images[0]?.imagePath) {
      return variant.images[0].imagePath;
    }
    const matchingImage = (product.images || []).find(
      (img) => Number(img.variantId) === Number(variant.id)
    );
    if (matchingImage?.imagePath) return matchingImage.imagePath;
  }
  return product.mainImage || product.images?.[0]?.imagePath || null;
}

export function isVariantAvailable(product, variant) {
  if (!variant) return false;
  if (!variant.isActive) return false;
  if (!variant.trackInventory || product?.allowBackorder) return true;
  if (variant.stock && typeof variant.stock.inStock === 'boolean') {
    return variant.stock.inStock;
  }
  return Number(variant.stockQuantity) > 0;
}

export function getProductColorSwatches(product, language = 'en') {
  if (!product || !Array.isArray(product.variants)) return [];
  const swatches = [];
  for (const variant of product.variants) {
    if (!variant.isActive) continue;
    const color = getVariantColor(variant, language);
    if (!color) continue;
    swatches.push({
      variantId: variant.id,
      variant,
      name: color.name,
      hex: color.hex,
      imagePath: getVariantImage(product, variant),
      hasSeparateImage: Boolean(
        variant.imagePath ||
          (product.images || []).some((img) => Number(img.variantId) === Number(variant.id))
      ),
      available: isVariantAvailable(product, variant),
      price: variant.price !== null && variant.price !== undefined ? Number(variant.price) : Number(product.price),
      originalPrice: variant.originalPrice !== null && variant.originalPrice !== undefined ? Number(variant.originalPrice) : product.originalPrice,
    });
  }
  return swatches;
}
