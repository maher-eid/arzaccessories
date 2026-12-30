/**
 * Computes public storefront stock status and badge strictly from configurable store_settings.
 *
 * Preserved Arz Accessories business rule (when stock_badge_rule === 'greater_than_threshold'):
 * - quantity === 0              -> Out of Stock ('out_of_stock')
 * - quantity > threshold (3)    -> Low Quantity badge ('low_quantity')
 * - 1 <= quantity <= threshold  -> No stock badge ('none')
 */
export function computeStockDisplay({
  quantity = 0,
  trackInventory = true,
  allowBackorder = false,
  threshold = 3,
  rule = 'greater_than_threshold',
} = {}) {
  const qty = Math.max(0, Number.isFinite(Number(quantity)) ? Math.trunc(Number(quantity)) : 0);
  const parsedThreshold = Number.isFinite(Number(threshold)) ? Math.max(0, Math.trunc(Number(threshold))) : 3;

  if (!trackInventory) {
    return {
      tracked: false,
      quantity: qty,
      inStock: true,
      allowBackorder: Boolean(allowBackorder),
      status: 'in_stock',
      badge: 'none',
      threshold: parsedThreshold,
      rule,
    };
  }

  if (qty <= 0) {
    return {
      tracked: true,
      quantity: 0,
      inStock: Boolean(allowBackorder),
      allowBackorder: Boolean(allowBackorder),
      status: allowBackorder ? 'backorder' : 'out_of_stock',
      badge: 'out_of_stock',
      threshold: parsedThreshold,
      rule,
    };
  }

  let badge = 'none';
  if (rule === 'greater_than_threshold') {
    badge = qty > parsedThreshold ? 'low_quantity' : 'none';
  } else if (rule === 'less_than_or_equal_threshold') {
    badge = qty <= parsedThreshold ? 'low_quantity' : 'none';
  }

  return {
    tracked: true,
    quantity: qty,
    inStock: true,
    allowBackorder: Boolean(allowBackorder),
    status: 'in_stock',
    badge,
    threshold: parsedThreshold,
    rule,
  };
}
