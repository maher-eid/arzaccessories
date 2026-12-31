import crypto from 'node:crypto';
import { execute, query, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';
import { getSettingsMap } from './settings.service.js';
import { imageStorage } from './imageStorage.service.js';
import { calculateShippingFee } from './shipping.service.js';
import { processOrderNotificationQueue } from './orderNotification.service.js';
import { logger } from '../utils/logger.js';

function roundMoney(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

function normalizePhoneDigits(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function normalizePaymentMethodInput(method) {
  if (method === 'cash' || method === 'cod') return 'cod';
  if (method === 'whish' || method === 'whish_manual') return 'whish_manual';
  return method;
}

function getPaymentMethodLabel(method) {
  switch (method) {
    case 'cod':
    case 'cash':
      return 'Cash on Delivery';
    case 'whish':
    case 'whish_manual':
      return 'Whish Transfer';
    default:
      return method;
  }
}

function computeOrderRequestHash(payload) {
  const canonical = {
    customerPhone: normalizePhoneDigits(payload.customerPhone),
    shippingCountry: payload.shippingCountry.toLowerCase(),
    shippingCity: payload.shippingCity.toLowerCase(),
    shippingArea: payload.shippingArea?.toLowerCase() || null,
    shippingAddress: payload.shippingAddress.toLowerCase(),
    paymentMethod: normalizePaymentMethodInput(payload.paymentMethod),
    couponCode: payload.couponCode || null,
    items: payload.items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId ?? null,
      iphoneModelId: item.iphoneModelId ?? null,
      quantity: item.quantity,
      customizationNotes: item.customizationNotes ?? null,
    })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

function generateOrderNumber() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ARZ-${y}${m}${d}-${rand}`;
}

function generateTrackingToken() {
  return crypto.randomBytes(16).toString('hex');
}

function formatOrderItem(row, { includePrivate = false } = {}) {
  let selectedOptions = null;
  if (row.selected_options_json) {
    try {
      selectedOptions = JSON.parse(row.selected_options_json);
    } catch {
      selectedOptions = null;
    }
  }

  const formatted = {
    id: Number(row.id),
    productId: row.product_id ? Number(row.product_id) : null,
    variantId: row.variant_id ? Number(row.variant_id) : null,
    productName: row.product_name,
    variantName: row.variant_name || null,
    sku: row.sku || null,
    imagePath: imageStorage.resolveLegacyImagePath(row.image_path, 'products'),
    selectedOptions,
    customizationNotes: row.customization_notes || null,
    customizationImagePath: row.customization_image_path || null,
    unitPrice: Number(row.unit_price),
    quantity: Number(row.quantity),
    lineTotal: Number(row.line_total),
  };

  if (includePrivate) {
    formatted.costPrice = row.cost_price !== null && row.cost_price !== undefined ? Number(row.cost_price) : null;
  }
  return formatted;
}

function formatOrder(row, items = [], history = [], payments = [], { includePrivate = false } = {}) {
  const base = {
    id: Number(row.id),
    orderNumber: row.order_number,
    trackingToken: row.tracking_token || null,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email || null,
    shippingCountry: row.shipping_country,
    shippingCity: row.shipping_city,
    shippingArea: row.shipping_area || null,
    shippingAddress: row.shipping_address,
    shippingBuildingDetails: row.shipping_building_details || null,
    deliveryNotes: row.delivery_notes || null,
    subtotal: Number(row.subtotal),
    discountTotal: Number(row.discount_total),
    shippingFee: Number(row.shipping_fee),
    total: Number(row.total),
    currency: row.currency,
    couponCode: row.coupon_code || null,
    paymentMethod: row.payment_method,
    paymentMethodLabel: getPaymentMethodLabel(row.payment_method),
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    customerNote: row.customer_note || null,
    placedAt: row.placed_at,
    updatedAt: row.updated_at,
    confirmedAt: row.confirmed_at || null,
    shippedAt: row.shipped_at || null,
    deliveredAt: row.delivered_at || null,
    cancelledAt: row.cancelled_at || null,
    items: items.map((i) => formatOrderItem(i, { includePrivate })),
    statusHistory: history.map((h) => ({
      id: Number(h.id),
      oldStatus: h.old_status || null,
      newStatus: h.new_status,
      note: h.note || null,
      createdAt: h.created_at,
      ...(includePrivate && h.admin_name ? { changedBy: h.admin_name } : {}),
    })),
  };

  if (includePrivate) {
    base.adminNote = row.admin_note || null;
    base.stockDeducted = Boolean(row.stock_deducted);
    base.stockRestored = Boolean(row.stock_restored);
    base.paymentTransactions = payments.map((pt) => ({
      id: Number(pt.id),
      provider: pt.provider,
      providerReference: pt.provider_reference || null,
      amount: Number(pt.amount),
      currency: pt.currency,
      status: pt.status,
      paidAt: pt.paid_at || null,
      createdAt: pt.created_at,
    }));
  }

  return base;
}

async function fetchOrderRelations(executor, orderId) {
  const [itemRows] = await executor.execute(
    'SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC',
    [orderId]
  );
  const [historyRows] = await executor.execute(
    `SELECT h.*, au.full_name AS admin_name
     FROM order_status_history h
     LEFT JOIN admin_users au ON au.id = h.changed_by_admin_id
     WHERE h.order_id = ?
     ORDER BY h.created_at ASC, h.id ASC`,
    [orderId]
  );
  const [paymentRows] = await executor.execute(
    'SELECT * FROM payment_transactions WHERE order_id = ? ORDER BY id ASC',
    [orderId]
  );
  return { itemRows, historyRows, paymentRows };
}

export async function createGuestOrder(
  payload,
  { headerIdempotencyKey = null, ipAddress = null } = {}
) {
  const idempotencyKey = payload.idempotencyKey || headerIdempotencyKey || null;
  const requestHash = computeOrderRequestHash(payload);
  const normalizedMethod = normalizePaymentMethodInput(payload.paymentMethod);

  try {
    const result = await withTransaction(async (conn) => {
      if (idempotencyKey) {
        const [existingOrders] = await conn.execute(
          'SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1 FOR UPDATE',
          [idempotencyKey]
        );
        if (existingOrders.length > 0) {
          const existing = existingOrders[0];
          if (existing.request_hash && existing.request_hash !== requestHash) {
            throw AppError.conflict(
              'Idempotency key already used for a different order payload',
              'IDEMPOTENCY_CONFLICT'
            );
          }
          const rel = await fetchOrderRelations(conn, existing.id);
          return {
            idempotentReplay: true,
            order: formatOrder(existing, rel.itemRows, rel.historyRows, rel.paymentRows, {
              includePrivate: false,
            }),
          };
        }
      }

      const settings = await getSettingsMap({ publicOnly: false, executor: conn });
      if (settings.checkout_guest_enabled === false) {
        throw AppError.forbidden('Guest checkout is currently disabled', 'CHECKOUT_DISABLED');
      }

      if (normalizedMethod === 'cod' && settings.payment_cod_enabled === false) {
        throw AppError.badRequest(
          'Cash on Delivery is currently disabled',
          null,
          'PAYMENT_METHOD_DISABLED'
        );
      }

      if (normalizedMethod === 'whish_manual' && settings.payment_whish_manual_enabled !== true) {
        throw AppError.badRequest(
          'Whish transfer payment is currently disabled',
          null,
          'PAYMENT_METHOD_DISABLED'
        );
      }

      if (normalizedMethod !== 'cod' && normalizedMethod !== 'whish_manual') {
        throw AppError.validation('Unsupported payment method');
      }

      // Deterministic lock ordering by ascending IDs to prevent deadlocks under concurrent orders
      const productIds = [...new Set(payload.items.map((i) => i.productId))].sort((a, b) => a - b);
      const variantIds = [
        ...new Set(payload.items.map((i) => i.variantId).filter((v) => v !== null && v !== undefined)),
      ].sort((a, b) => a - b);

      const prodPlaceholders = productIds.map(() => '?').join(',');
      const [lockedProducts] = await conn.query(
        `SELECT p.*,
           (SELECT pt.name FROM product_translations pt WHERE pt.product_id = p.id AND pt.language_code = 'en' LIMIT 1) AS name_en,
           (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image,
           (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = 1) AS active_variant_count
         FROM products p
         WHERE p.id IN (${prodPlaceholders})
         ORDER BY p.id ASC
         FOR UPDATE`,
        productIds
      );

      const productMap = new Map(lockedProducts.map((p) => [Number(p.id), p]));
      const productRemainingStock = new Map(
        lockedProducts.map((p) => [Number(p.id), Number(p.stock_quantity)])
      );

      const variantMap = new Map();
      const variantRemainingStock = new Map();
      const variantImageMap = new Map();
      const variantAttrsMap = new Map();
      if (variantIds.length > 0) {
        const varPlaceholders = variantIds.map(() => '?').join(',');
        const [lockedVariants] = await conn.query(
          `SELECT * FROM product_variants WHERE id IN (${varPlaceholders}) ORDER BY id ASC FOR UPDATE`,
          variantIds
        );
        for (const v of lockedVariants) {
          variantMap.set(Number(v.id), v);
          variantRemainingStock.set(Number(v.id), Number(v.stock_quantity));
        }

        const [varImageRows] = await conn.query(
          `SELECT variant_id, image_path
           FROM product_images
           WHERE variant_id IN (${varPlaceholders})
           ORDER BY is_primary DESC, sort_order ASC, id ASC`,
          variantIds
        );
        for (const row of varImageRows) {
          const vid = Number(row.variant_id);
          if (!variantImageMap.has(vid)) {
            variantImageMap.set(vid, row.image_path);
          }
        }

        const [varAttrRows] = await conn.query(
          `SELECT vav.variant_id,
             pa.code AS attribute_code, pa.display_type,
             pav.value_code, pav.swatch_value,
             pat_en.name AS attribute_name_en, pat_ar.name AS attribute_name_ar,
             pavt_en.label AS label_en, pavt_ar.label AS label_ar
           FROM variant_attribute_values vav
           JOIN product_attribute_values pav ON pav.id = vav.attribute_value_id
           JOIN product_attributes pa ON pa.id = pav.attribute_id
           LEFT JOIN product_attribute_translations pat_en ON pat_en.attribute_id = pa.id AND pat_en.language_code = 'en'
           LEFT JOIN product_attribute_translations pat_ar ON pat_ar.attribute_id = pa.id AND pat_ar.language_code = 'ar'
           LEFT JOIN product_attribute_value_translations pavt_en ON pavt_en.attribute_value_id = pav.id AND pavt_en.language_code = 'en'
           LEFT JOIN product_attribute_value_translations pavt_ar ON pavt_ar.attribute_value_id = pav.id AND pavt_ar.language_code = 'ar'
           WHERE vav.variant_id IN (${varPlaceholders})
           ORDER BY pa.id ASC, pav.sort_order ASC`,
          variantIds
        );
        for (const row of varAttrRows) {
          const vid = Number(row.variant_id);
          if (!variantAttrsMap.has(vid)) variantAttrsMap.set(vid, []);
          variantAttrsMap.get(vid).push({
            attributeCode: row.attribute_code,
            attributeNameEn: row.attribute_name_en || row.attribute_code,
            attributeNameAr: row.attribute_name_ar || row.attribute_name_en || row.attribute_code,
            displayType: row.display_type,
            valueCode: row.value_code,
            labelEn: row.label_en || row.value_code,
            labelAr: row.label_ar || row.label_en || row.value_code,
            swatchValue: row.swatch_value || null,
          });
        }
      }

      // Load product compatible iPhone models for validation if needed
      const [compatRows] = await conn.query(
        `SELECT pim.product_id, pim.iphone_model_id, im.model_name, im.is_active
         FROM product_iphone_models pim
         JOIN iphone_models im ON im.id = pim.iphone_model_id
         WHERE pim.product_id IN (${prodPlaceholders})`,
        productIds
      );
      const compatByProduct = new Map();
      for (const row of compatRows) {
        const pid = Number(row.product_id);
        if (!compatByProduct.has(pid)) compatByProduct.set(pid, new Map());
        compatByProduct.get(pid).set(Number(row.iphone_model_id), row);
      }

      // Resolve and validate every cart line from authoritative DB rows
      let subtotal = 0;
      const preparedItems = [];
      const pendingMovements = [];

      for (const item of payload.items) {
        const product = productMap.get(item.productId);
        if (!product || product.deleted_at !== null || product.status !== 'active' || !product.is_active) {
          throw AppError.badRequest(
            `Product ID ${item.productId} is unavailable or inactive`,
            null,
            'PRODUCT_UNAVAILABLE'
          );
        }

        let variant = null;
        const productRequiresVariant = Boolean(product.has_variants || Number(product.active_variant_count) > 0);
        if (productRequiresVariant) {
          if (!item.variantId) {
            throw AppError.badRequest(
              `Variant selection is required for product "${product.name_en || product.slug}"`,
              null,
              'VARIANT_REQUIRED'
            );
          }
          variant = variantMap.get(item.variantId);
          if (!variant || Number(variant.product_id) !== Number(product.id) || !variant.is_active) {
            throw AppError.badRequest(
              `Selected variant ${item.variantId} is unavailable for product ${product.id}`,
              null,
              'VARIANT_UNAVAILABLE'
            );
          }
        } else if (item.variantId) {
          throw AppError.badRequest(
            `Product "${product.name_en || product.slug}" does not support variants`,
            null,
            'INVALID_VARIANT'
          );
        }

        // Validate optional iPhone model selection
        let iphoneModelInfo = null;
        if (item.iphoneModelId) {
          const [modelRows] = await conn.execute(
            'SELECT id, model_name, slug, is_active FROM iphone_models WHERE id = ? LIMIT 1',
            [item.iphoneModelId]
          );
          if (modelRows.length === 0 || !modelRows[0].is_active) {
            throw AppError.badRequest(
              `Selected iPhone model ${item.iphoneModelId} is unavailable`,
              null,
              'INVALID_IPHONE_MODEL'
            );
          }
          const productCompat = compatByProduct.get(Number(product.id));
          if (productCompat && productCompat.size > 0 && !productCompat.has(item.iphoneModelId)) {
            throw AppError.badRequest(
              `Product "${product.name_en || product.slug}" is not compatible with ${modelRows[0].model_name}`,
              null,
              'INCOMPATIBLE_IPHONE_MODEL'
            );
          }
          iphoneModelInfo = {
            id: Number(modelRows[0].id),
            modelName: modelRows[0].model_name,
            slug: modelRows[0].slug,
          };
        }

        // Authoritative price & cost lookup (NEVER trust client prices)
        const unitPrice =
          variant && variant.price !== null ? Number(variant.price) : Number(product.price);
        const costPrice =
          variant && variant.cost_price !== null
            ? Number(variant.cost_price)
            : product.cost_price !== null
            ? Number(product.cost_price)
            : null;
        const lineTotal = roundMoney(unitPrice * item.quantity);
        subtotal = roundMoney(subtotal + lineTotal);

        // Stock verification & in-transaction reservation/deduction
        const allowBackorder = Boolean(product.allow_backorder);
        if (variant) {
          const tracked = Boolean(variant.track_inventory);
          const before = variantRemainingStock.get(Number(variant.id));
          if (tracked && before < item.quantity) {
            throw AppError.conflict(
              `Insufficient stock for "${product.name_en || product.slug}" (${variant.title || variant.sku || variant.id}). Available: ${before}, requested: ${item.quantity}`,
              'INSUFFICIENT_STOCK'
            );
          }
          if (tracked) {
            const nextQty = before - item.quantity;
            variantRemainingStock.set(Number(variant.id), nextQty);
            pendingMovements.push({
              productId: Number(product.id),
              variantId: Number(variant.id),
              quantityChange: -item.quantity,
              quantityBefore: before,
              quantityAfter: nextQty,
              targetTable: 'product_variants',
              targetId: Number(variant.id),
            });
          }
        } else {
          const tracked = Boolean(product.track_inventory);
          const before = productRemainingStock.get(Number(product.id));
          if (tracked && !allowBackorder && before < item.quantity) {
            throw AppError.conflict(
              `Insufficient stock for "${product.name_en || product.slug}". Available: ${before}, requested: ${item.quantity}`,
              'INSUFFICIENT_STOCK'
            );
          }
          if (tracked) {
            const nextQty = before - item.quantity;
            productRemainingStock.set(Number(product.id), nextQty);
            pendingMovements.push({
              productId: Number(product.id),
              variantId: null,
              quantityChange: -item.quantity,
              quantityBefore: before,
              quantityAfter: nextQty,
              targetTable: 'products',
              targetId: Number(product.id),
            });
          }
        }

        const variantAttributes = variant ? variantAttrsMap.get(Number(variant.id)) || [] : [];
        const colorAttr = variantAttributes.find(
          (attr) => attr.attributeCode === 'color' || attr.displayType === 'color'
        );
        const authoritativeColor = colorAttr
          ? {
              name: colorAttr.labelEn,
              nameEn: colorAttr.labelEn,
              nameAr: colorAttr.labelAr,
              valueCode: colorAttr.valueCode,
              hex: colorAttr.swatchValue,
            }
          : null;
        const resolvedVariantName = variant
          ? variant.title ||
            variantAttributes.map((attr) => attr.labelEn).filter(Boolean).join(' · ') ||
            null
          : null;
        const resolvedImagePath =
          (variant && variantImageMap.get(Number(variant.id))) || product.primary_image || null;

        const mergedSelectedOptions = {
          ...(item.selectedOptions || {}),
          ...(iphoneModelInfo ? { iphoneModel: iphoneModelInfo } : {}),
          ...(variantAttributes.length > 0 ? { attributes: variantAttributes } : {}),
          ...(authoritativeColor ? { color: authoritativeColor } : {}),
        };

        preparedItems.push({
          productId: Number(product.id),
          variantId: variant ? Number(variant.id) : null,
          productName: product.name_en || product.slug,
          variantName: resolvedVariantName,
          sku: (variant && variant.sku) || product.sku || null,
          imagePath: resolvedImagePath,
          selectedOptionsJson:
            Object.keys(mergedSelectedOptions).length > 0
              ? JSON.stringify(mergedSelectedOptions)
              : null,
          customizationNotes: item.customizationNotes ?? null,
          unitPrice,
          costPrice,
          quantity: item.quantity,
          lineTotal,
        });
      }

      // Coupon calculation on server
      let coupon = null;
      let discountTotal = 0;
      if (payload.couponCode) {
        const [couponRows] = await conn.execute(
          'SELECT * FROM coupons WHERE code = ? LIMIT 1 FOR UPDATE',
          [payload.couponCode]
        );
        if (couponRows.length === 0 || !couponRows[0].is_active) {
          throw AppError.badRequest('Invalid or inactive coupon code', null, 'INVALID_COUPON');
        }
        coupon = couponRows[0];
        const now = new Date();
        if (coupon.starts_at && new Date(coupon.starts_at) > now) {
          throw AppError.badRequest('Coupon is not active yet', null, 'COUPON_NOT_STARTED');
        }
        if (coupon.expires_at && new Date(coupon.expires_at) < now) {
          throw AppError.badRequest('Coupon has expired', null, 'COUPON_EXPIRED');
        }
        if (subtotal < Number(coupon.minimum_order_amount || 0)) {
          throw AppError.badRequest(
            `Coupon requires a minimum order amount of ${coupon.minimum_order_amount}`,
            null,
            'COUPON_MINIMUM_NOT_MET'
          );
        }
        if (coupon.usage_limit !== null) {
          const [usageRows] = await conn.execute(
            'SELECT COUNT(*) AS used FROM coupon_redemptions WHERE coupon_id = ?',
            [coupon.id]
          );
          if (Number(usageRows[0].used) >= Number(coupon.usage_limit)) {
            throw AppError.badRequest('Coupon usage limit has been reached', null, 'COUPON_EXHAUSTED');
          }
        }

        if (coupon.discount_type === 'percentage') {
          discountTotal = roundMoney((subtotal * Number(coupon.discount_value)) / 100);
          if (coupon.maximum_discount_amount !== null) {
            discountTotal = Math.min(discountTotal, Number(coupon.maximum_discount_amount));
          }
        } else {
          discountTotal = roundMoney(Number(coupon.discount_value));
        }
        discountTotal = Math.min(discountTotal, subtotal);
      }

      // The submitted payload never includes or determines a shipping price.
      const { shippingFee } = await calculateShippingFee(conn, {
        shippingCity: payload.shippingCity,
        shippingArea: payload.shippingArea,
      });
      const freeThreshold = Number(settings.free_shipping_threshold ?? 0);
      const payableShippingFee =
        freeThreshold > 0 && subtotal >= freeThreshold ? 0 : roundMoney(shippingFee);
      const total = roundMoney(Math.max(0, subtotal - discountTotal + payableShippingFee));
      const currency = String(settings.currency || 'USD').slice(0, 3);

      const orderNumber = generateOrderNumber();
      const trackingToken = generateTrackingToken();

      const [orderRes] = await conn.execute(
        `INSERT INTO orders (
          order_number, idempotency_key, request_hash, tracking_token,
          customer_name, customer_email, customer_phone,
          shipping_country, shipping_city, shipping_area, shipping_address,
          shipping_building_details, delivery_notes,
          subtotal, discount_total, shipping_fee, total, currency,
          coupon_id, coupon_code,
          payment_method, payment_status, order_status,
          customer_note, stock_deducted, stock_restored
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?, 1, 0)`,
        [
          orderNumber,
          idempotencyKey,
          requestHash,
          trackingToken,
          payload.customerName,
          payload.customerEmail,
          payload.customerPhone,
          payload.shippingCountry,
          payload.shippingCity,
          payload.shippingArea,
          payload.shippingAddress,
          payload.shippingBuildingDetails,
          payload.deliveryNotes,
          subtotal,
          discountTotal,
          payableShippingFee,
          total,
          currency,
          coupon ? coupon.id : null,
          coupon ? coupon.code : null,
          normalizedMethod,
          payload.customerNote,
        ]
      );

      const orderId = Number(orderRes.insertId);

      // Insert order items
      for (const item of preparedItems) {
        await conn.execute(
          `INSERT INTO order_items (
            order_id, product_id, variant_id, product_name, variant_name,
            sku, image_path, selected_options_json, customization_notes,
            unit_price, cost_price, quantity, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            item.productId,
            item.variantId,
            item.productName,
            item.variantName,
            item.sku,
            item.imagePath,
            item.selectedOptionsJson,
            item.customizationNotes,
            item.unitPrice,
            item.costPrice,
            item.quantity,
            item.lineTotal,
          ]
        );
      }

      // Apply inventory deductions and record movements
      for (const move of pendingMovements) {
        await conn.execute(
          `UPDATE \`${move.targetTable}\` SET stock_quantity = ? WHERE id = ?`,
          [move.quantityAfter, move.targetId]
        );
        await conn.execute(
          `INSERT INTO inventory_movements (
            product_id, variant_id, movement_type,
            quantity_change, quantity_before, quantity_after,
            reference_type, reference_id, reason
          ) VALUES (?, ?, 'sale', ?, ?, ?, 'order', ?, ?)`,
          [
            move.productId,
            move.variantId,
            move.quantityChange,
            move.quantityBefore,
            move.quantityAfter,
            orderId,
            `Stock reserved/deducted for order ${orderNumber}`,
          ]
        );
      }

      // Order history & payment transaction record
      await conn.execute(
        `INSERT INTO order_status_history (order_id, old_status, new_status, note)
         VALUES (?, NULL, 'pending', 'Order placed')`,
        [orderId]
      );

      await conn.execute(
        `INSERT INTO payment_transactions (order_id, provider, amount, currency, status)
         VALUES (?, ?, ?, ?, 'pending')`,
        [orderId, normalizedMethod, total, currency]
      );

      if (coupon) {
        await conn.execute(
          `INSERT INTO coupon_redemptions (coupon_id, order_id, discount_amount)
           VALUES (?, ?, ?)`,
          [coupon.id, orderId, discountTotal]
        );
      }

      const [orderRows] = await conn.execute('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
      const rel = await fetchOrderRelations(conn, orderId);
      const formattedOrder = formatOrder(
        orderRows[0],
        rel.itemRows,
        rel.historyRows,
        rel.paymentRows,
        { includePrivate: false }
      );
      const notificationSnapshot = {
        orderNumber: formattedOrder.orderNumber,
        customerName: formattedOrder.customerName,
        customerPhone: formattedOrder.customerPhone,
        shippingCountry: formattedOrder.shippingCountry,
        shippingCity: formattedOrder.shippingCity,
        shippingArea: formattedOrder.shippingArea,
        shippingAddress: formattedOrder.shippingAddress,
        shippingBuildingDetails: formattedOrder.shippingBuildingDetails,
        subtotal: formattedOrder.subtotal,
        shippingFee: formattedOrder.shippingFee,
        total: formattedOrder.total,
        currency: formattedOrder.currency,
        paymentMethodLabel: formattedOrder.paymentMethodLabel,
        customerNote: formattedOrder.customerNote,
        placedAt: formattedOrder.placedAt,
        items: formattedOrder.items,
      };
      await conn.execute(
        `INSERT INTO order_notification_outbox (order_id, payload_json)
         VALUES (?, ?)`,
        [orderId, JSON.stringify(notificationSnapshot)]
      );

      void ipAddress;
      return {
        idempotentReplay: false,
        order: formattedOrder,
      };
    });
    if (!result.idempotentReplay) {
      void processOrderNotificationQueue().catch((error) => {
        logger.error('Unable to process the order notification queue', {
          errorCode: error?.code || 'ORDER_NOTIFICATION_QUEUE_ERROR',
        });
      });
    }
    return result;
  } catch (error) {
    // Handle simultaneous duplicate Idempotency-Key race gracefully
    if (error?.code === 'ER_DUP_ENTRY' && idempotencyKey) {
      const existingRows = await execute(
        'SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1',
        [idempotencyKey]
      );
      if (existingRows.length > 0) {
        const existing = existingRows[0];
        if (existing.request_hash && existing.request_hash !== requestHash) {
          throw AppError.conflict(
            'Idempotency key already used for a different order payload',
            'IDEMPOTENCY_CONFLICT'
          );
        }
        const itemRows = await execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [
          existing.id,
        ]);
        const historyRows = await execute(
          'SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC, id ASC',
          [existing.id]
        );
        return {
          idempotentReplay: true,
          order: formatOrder(existing, itemRows, historyRows, [], { includePrivate: false }),
        };
      }
    }
    throw error;
  }
}

export async function trackPublicOrder({ orderNumber, phone, token }) {
  const rows = await execute('SELECT * FROM orders WHERE order_number = ? LIMIT 1', [orderNumber]);
  if (rows.length === 0) {
    throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
  }

  const order = rows[0];
  let verified = false;
  if (token && order.tracking_token && token === order.tracking_token) {
    verified = true;
  } else if (phone) {
    const incomingDigits = normalizePhoneDigits(phone);
    const storedDigits = normalizePhoneDigits(order.customer_phone);
    if (
      incomingDigits.length >= 4 &&
      (storedDigits === incomingDigits ||
        storedDigits.endsWith(incomingDigits) ||
        incomingDigits.endsWith(storedDigits))
    ) {
      verified = true;
    }
  }

  if (!verified) {
    throw AppError.notFound('Order not found or verification details do not match', 'ORDER_NOT_FOUND');
  }

  const itemRows = await execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [
    order.id,
  ]);
  const historyRows = await execute(
    'SELECT id, old_status, new_status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC, id ASC',
    [order.id]
  );

  return {
    orderNumber: order.order_number,
    orderStatus: order.order_status,
    paymentMethod: order.payment_method,
    paymentMethodLabel: getPaymentMethodLabel(order.payment_method),
    paymentStatus: order.payment_status,
    currency: order.currency,
    subtotal: Number(order.subtotal),
    discountTotal: Number(order.discount_total),
    shippingFee: Number(order.shipping_fee),
    total: Number(order.total),
    shippingCity: order.shipping_city,
    shippingArea: order.shipping_area || null,
    placedAt: order.placed_at,
    confirmedAt: order.confirmed_at || null,
    shippedAt: order.shipped_at || null,
    deliveredAt: order.delivered_at || null,
    cancelledAt: order.cancelled_at || null,
    items: itemRows.map((i) => formatOrderItem(i, { includePrivate: false })),
    statusHistory: historyRows.map((h) => ({
      id: Number(h.id),
      oldStatus: h.old_status || null,
      newStatus: h.new_status,
      note: h.note || null,
      createdAt: h.created_at,
    })),
  };
}

export async function listAdminOrders({
  page = 1,
  limit = 24,
  status = 'all',
  paymentStatus = 'all',
  paymentMethod,
  search,
  q,
} = {}) {
  const where = [];
  const params = [];

  if (status && status !== 'all') {
    where.push('o.order_status = ?');
    params.push(status);
  }
  if (paymentStatus && paymentStatus !== 'all') {
    where.push('o.payment_status = ?');
    params.push(paymentStatus);
  }
  if (paymentMethod) {
    where.push('o.payment_method = ?');
    params.push(paymentMethod);
  }

  const keyword = (q || search || '').trim();
  if (keyword) {
    const like = `%${keyword}%`;
    where.push(
      '(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR o.shipping_city LIKE ?)'
    );
    params.push(like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countRows = await query(`SELECT COUNT(*) AS total FROM orders o ${whereSql}`, params);
  const total = Number(countRows[0]?.total || 0);
  const offset = (page - 1) * limit;

  const orderRows = await query(
    `SELECT o.*,
       (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
     FROM orders o
     ${whereSql}
     ORDER BY o.placed_at DESC, o.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const items = orderRows.map((row) => ({
    id: Number(row.id),
    orderNumber: row.order_number,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    shippingCity: row.shipping_city,
    shippingArea: row.shipping_area || null,
    itemCount: Number(row.item_count || 0),
    subtotal: Number(row.subtotal),
    discountTotal: Number(row.discount_total),
    shippingFee: Number(row.shipping_fee),
    total: Number(row.total),
    currency: row.currency,
    paymentMethod: row.payment_method,
    paymentMethodLabel: getPaymentMethodLabel(row.payment_method),
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    stockDeducted: Boolean(row.stock_deducted),
    stockRestored: Boolean(row.stock_restored),
    placedAt: row.placed_at,
    updatedAt: row.updated_at,
  }));

  return { items, total, page, limit };
}

export async function getAdminOrderById(id) {
  const rows = await execute('SELECT * FROM orders WHERE id = ? LIMIT 1', [id]);
  if (rows.length === 0) {
    throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
  }
  const order = rows[0];
  const itemRows = await execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [id]);
  const historyRows = await execute(
    `SELECT h.*, au.full_name AS admin_name
     FROM order_status_history h
     LEFT JOIN admin_users au ON au.id = h.changed_by_admin_id
     WHERE h.order_id = ?
     ORDER BY h.created_at ASC, h.id ASC`,
    [id]
  );
  const paymentRows = await execute(
    'SELECT * FROM payment_transactions WHERE order_id = ? ORDER BY id ASC',
    [id]
  );

  return formatOrder(order, itemRows, historyRows, paymentRows, { includePrivate: true });
}

export async function updateAdminOrderStatus(
  id,
  { status: newStatus, paymentStatus, note = null },
  { adminUserId = null, ipAddress = null } = {}
) {
  return withTransaction(async (conn) => {
    const [orderRows] = await conn.execute('SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (orderRows.length === 0) {
      throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
    }
    const order = orderRows[0];
    const currentStatus = order.order_status;

    if (currentStatus === newStatus && !paymentStatus) {
      const rel = await fetchOrderRelations(conn, id);
      return formatOrder(order, rel.itemRows, rel.historyRows, rel.paymentRows, {
        includePrivate: true,
      });
    }

    if (currentStatus === 'cancelled' && newStatus !== 'cancelled') {
      throw AppError.conflict(
        'Cannot change status of an already cancelled order',
        'ORDER_ALREADY_CANCELLED'
      );
    }

    if (currentStatus === 'delivered' && newStatus === 'cancelled') {
      throw AppError.conflict(
        'Delivered orders cannot be cancelled directly via status update',
        'CANNOT_CANCEL_DELIVERED_ORDER'
      );
    }

    let nextStockRestored = Number(order.stock_restored);

    // Restore stock ONLY if previously deducted AND not already restored
    if (newStatus === 'cancelled' && Number(order.stock_deducted) === 1 && nextStockRestored === 0) {
      const [items] = await conn.execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [
        id,
      ]);

      const prodIds = [
        ...new Set(items.filter((i) => i.product_id && !i.variant_id).map((i) => Number(i.product_id))),
      ].sort((a, b) => a - b);
      const varIds = [
        ...new Set(items.filter((i) => i.variant_id).map((i) => Number(i.variant_id))),
      ].sort((a, b) => a - b);

      const prodMap = new Map();
      if (prodIds.length > 0) {
        const ph = prodIds.map(() => '?').join(',');
        const [prods] = await conn.query(
          `SELECT id, stock_quantity, track_inventory FROM products WHERE id IN (${ph}) ORDER BY id ASC FOR UPDATE`,
          prodIds
        );
        for (const p of prods) prodMap.set(Number(p.id), p);
      }

      const varMap = new Map();
      if (varIds.length > 0) {
        const vh = varIds.map(() => '?').join(',');
        const [vars] = await conn.query(
          `SELECT id, product_id, stock_quantity, track_inventory FROM product_variants WHERE id IN (${vh}) ORDER BY id ASC FOR UPDATE`,
          varIds
        );
        for (const v of vars) varMap.set(Number(v.id), v);
      }

      for (const item of items) {
        const qty = Number(item.quantity);
        if (item.variant_id && varMap.has(Number(item.variant_id))) {
          const variant = varMap.get(Number(item.variant_id));
          if (variant.track_inventory) {
            const before = Number(variant.stock_quantity);
            const after = before + qty;
            variant.stock_quantity = after;
            await conn.execute('UPDATE product_variants SET stock_quantity = ? WHERE id = ?', [
              after,
              variant.id,
            ]);
            await conn.execute(
              `INSERT INTO inventory_movements (
                product_id, variant_id, movement_type,
                quantity_change, quantity_before, quantity_after,
                reference_type, reference_id, reason, created_by_admin_id
              ) VALUES (?, ?, 'cancellation', ?, ?, ?, 'order', ?, ?, ?)`,
              [
                variant.product_id,
                variant.id,
                qty,
                before,
                after,
                order.id,
                note || `Stock restored on cancellation of order ${order.order_number}`,
                adminUserId,
              ]
            );
          }
        } else if (item.product_id && prodMap.has(Number(item.product_id))) {
          const product = prodMap.get(Number(item.product_id));
          if (product.track_inventory) {
            const before = Number(product.stock_quantity);
            const after = before + qty;
            product.stock_quantity = after;
            await conn.execute('UPDATE products SET stock_quantity = ? WHERE id = ?', [
              after,
              product.id,
            ]);
            await conn.execute(
              `INSERT INTO inventory_movements (
                product_id, variant_id, movement_type,
                quantity_change, quantity_before, quantity_after,
                reference_type, reference_id, reason, created_by_admin_id
              ) VALUES (?, NULL, 'cancellation', ?, ?, ?, 'order', ?, ?, ?)`,
              [
                product.id,
                qty,
                before,
                after,
                order.id,
                note || `Stock restored on cancellation of order ${order.order_number}`,
                adminUserId,
              ]
            );
          }
        }
      }

      nextStockRestored = 1;
    }

    const nextPaymentStatus = paymentStatus || order.payment_status;
    await conn.execute(
      `UPDATE orders SET
        order_status = ?,
        payment_status = ?,
        stock_restored = ?,
        confirmed_at = CASE WHEN ? = 'confirmed' AND confirmed_at IS NULL THEN NOW() ELSE confirmed_at END,
        shipped_at = CASE WHEN ? = 'shipped' AND shipped_at IS NULL THEN NOW() ELSE shipped_at END,
        delivered_at = CASE WHEN ? = 'delivered' AND delivered_at IS NULL THEN NOW() ELSE delivered_at END,
        cancelled_at = CASE WHEN ? = 'cancelled' AND cancelled_at IS NULL THEN NOW() ELSE cancelled_at END
      WHERE id = ?`,
      [
        newStatus,
        nextPaymentStatus,
        nextStockRestored,
        newStatus,
        newStatus,
        newStatus,
        newStatus,
        id,
      ]
    );

    if (currentStatus !== newStatus) {
      await conn.execute(
        `INSERT INTO order_status_history (order_id, old_status, new_status, note, changed_by_admin_id)
         VALUES (?, ?, ?, ?, ?)`,
        [id, currentStatus, newStatus, note, adminUserId]
      );
    }

    if (paymentStatus && paymentStatus !== order.payment_status) {
      const mappedTxStatus = paymentStatus === 'partially_refunded' ? 'refunded' : paymentStatus;
      await conn.execute(
        `UPDATE payment_transactions
         SET status = ?, paid_at = CASE WHEN ? = 'paid' AND paid_at IS NULL THEN NOW() ELSE paid_at END
         WHERE order_id = ?`,
        [mappedTxStatus, paymentStatus, id]
      );
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'order.status_update',
      entityType: 'orders',
      entityId: id,
      details: {
        oldStatus: currentStatus,
        newStatus,
        stockRestored: Boolean(nextStockRestored),
      },
      ipAddress,
    });

    const [updatedRows] = await conn.execute('SELECT * FROM orders WHERE id = ? LIMIT 1', [id]);
    const rel = await fetchOrderRelations(conn, id);
    return formatOrder(updatedRows[0], rel.itemRows, rel.historyRows, rel.paymentRows, {
      includePrivate: true,
    });
  });
}

export async function updateAdminOrderNotes(
  id,
  adminNote,
  { adminUserId = null, ipAddress = null } = {}
) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT id FROM orders WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (rows.length === 0) {
      throw AppError.notFound('Order not found', 'ORDER_NOT_FOUND');
    }

    await conn.execute('UPDATE orders SET admin_note = ? WHERE id = ?', [adminNote, id]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'order.notes_update',
      entityType: 'orders',
      entityId: id,
      ipAddress,
    });

    const [updated] = await conn.execute('SELECT * FROM orders WHERE id = ? LIMIT 1', [id]);
    const rel = await fetchOrderRelations(conn, id);
    return formatOrder(updated[0], rel.itemRows, rel.historyRows, rel.paymentRows, {
      includePrivate: true,
    });
  });
}

export async function getAdminOrderInvoice(id) {
  const order = await getAdminOrderById(id);
  const settings = await getSettingsMap({ publicOnly: true });

  return {
    invoiceNumber: `INV-${order.orderNumber}`,
    generatedAt: new Date().toISOString(),
    store: {
      name: settings.store_name || 'Arz Accessories',
      country: settings.country || 'Lebanon',
      whatsappNumber: settings.whatsapp_number || null,
      currency: order.currency || settings.currency || 'USD',
    },
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      placedAt: order.placedAt,
      orderStatus: order.orderStatus,
      paymentMethod: order.paymentMethod,
      paymentMethodLabel: order.paymentMethodLabel,
      paymentStatus: order.paymentStatus,
    },
    customer: {
      name: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
      country: order.shippingCountry,
      city: order.shippingCity,
      area: order.shippingArea,
      address: order.shippingAddress,
      buildingDetails: order.shippingBuildingDetails,
    },
    items: order.items.map((item) => ({
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku,
      selectedOptions: item.selectedOptions,
      customizationNotes: item.customizationNotes,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
    totals: {
      subtotal: order.subtotal,
      discountTotal: order.discountTotal,
      shippingFee: order.shippingFee,
      total: order.total,
      currency: order.currency,
      couponCode: order.couponCode,
    },
  };
}
