import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from './useLanguage';
import { useCart } from './useCart';
import { fetchProductBySlug } from '../services/catalogService';
import { getVariantColor, getVariantImage } from '../utils/productColors';

function resolveFreshLine(item, product, language = 'en') {
  const variant = item.variantId
    ? product.variants.find((candidate) => candidate.id === item.variantId)
    : null;

  if ((product.hasVariants && !variant) || (!product.hasVariants && item.variantId)) {
    return { status: 'unavailable', product };
  }

  if (
    item.iphoneModelId &&
    !product.compatibleIphoneModels.some((model) => model.id === item.iphoneModelId) &&
    variant?.iphoneModel?.id !== item.iphoneModelId
  ) {
    return { status: 'unavailable', product };
  }

  const stockTarget = variant || product;
  const stockQuantity = Number(stockTarget.stockQuantity);
  const trackInventory = Boolean(stockTarget.trackInventory);
  const allowBackorder = Boolean(product.allowBackorder);
  const status =
    trackInventory && !allowBackorder && stockQuantity < item.quantity
      ? 'insufficient'
      : 'available';
  const unitPrice =
    variant?.price !== null && variant?.price !== undefined
      ? Number(variant.price)
      : Number(product.price);
  const color = getVariantColor(variant, language);

  return {
    status,
    product,
    updates: {
      productName: product.name,
      slug: product.slug,
      imagePath: getVariantImage(product, variant),
      variantName: variant?.title || color?.name || null,
      colorName: color?.name || null,
      colorHex: color?.hex || null,
      iphoneModelName:
        product.compatibleIphoneModels.find((model) => model.id === item.iphoneModelId)?.modelName ||
        (variant?.iphoneModel?.id === item.iphoneModelId ? variant.iphoneModel.modelName : null) ||
        null,
      unitPrice,
      stockQuantity,
      trackInventory,
      allowBackorder,
    },
  };
}

export function useFreshCart() {
  const { items, updateItem } = useCart();
  const { language } = useLanguage();
  const [lines, setLines] = useState({});
  const [loading, setLoading] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    if (items.length === 0) {
      setLines({});
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);

    Promise.all(
      items.map(async (item) => {
        try {
          const product = await fetchProductBySlug(item.slug, {
            signal: controller.signal,
            lang: language,
          });
          return [item.key, resolveFreshLine(item, product, language)];
        } catch (error) {
          if (controller.signal.aborted) return null;
          return [
            item.key,
            {
              status: error?.status === 404 ? 'unavailable' : 'error',
              error,
            },
          ];
        }
      })
    ).then((results) => {
      if (controller.signal.aborted) return;
      const nextLines = Object.fromEntries(results.filter(Boolean));
      setLines(nextLines);
      for (const item of items) {
        const line = nextLines[item.key];
        if (line?.updates) updateItem(item.key, line.updates);
      }
      setLoading(false);
    });

    return () => controller.abort();
  }, [items, language, refreshVersion, updateItem]);

  const refresh = useCallback(() => setRefreshVersion((version) => version + 1), []);
  const blocked = useMemo(
    () => items.some((item) => lines[item.key]?.status !== 'available'),
    [items, lines]
  );

  return { lines, loading, blocked, refresh };
}
