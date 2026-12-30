import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { execute, withTransaction } from '../config/database.js';
import { logger } from '../utils/logger.js';

const ORDER_NOTIFICATION_TO = 'accessoriesarz@gmail.com';
const MAX_ATTEMPTS = 8;
const MAX_BATCH_SIZE = 10;
let smtpConfigurationWarningLogged = false;

export function isOrderEmailConfigured() {
  return !env.isTest && Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD && env.SMTP_FROM);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSelectedOptions(item) {
  const options = [];
  if (item.variantName) options.push(item.variantName);
  if (item.selectedOptions?.color?.name && item.selectedOptions.color.name !== item.variantName) {
    options.push(item.selectedOptions.color.name);
  }
  for (const attribute of item.selectedOptions?.attributes || []) {
    if (attribute.labelEn && !options.includes(attribute.labelEn)) options.push(attribute.labelEn);
  }
  if (item.selectedOptions?.iphoneModel?.modelName) options.push(item.selectedOptions.iphoneModel.modelName);
  return options.join(', ') || 'Standard';
}

export function buildOrderNotificationEmail(order) {
  const address = [
    order.shippingAddress,
    order.shippingBuildingDetails,
    order.shippingArea,
    order.shippingCity,
    order.shippingCountry,
  ].filter(Boolean).join(', ');
  const lines = order.items.map((item) => ({
    productName: item.productName,
    options: getSelectedOptions(item),
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
  }));
  const money = (value) => `${Number(value).toFixed(2)} ${order.currency}`;
  const textItems = lines.map((item) =>
    `- ${item.productName} (${item.options}) × ${item.quantity}: ${money(item.unitPrice)} each; ${money(item.lineTotal)}`
  );
  const htmlItems = lines.map((item) => `
    <tr>
      <td style="padding:10px;border-bottom:1px solid #e1e5ea">${escapeHtml(item.productName)}<br><small>${escapeHtml(item.options)}</small></td>
      <td style="padding:10px;border-bottom:1px solid #e1e5ea;text-align:center">${item.quantity}</td>
      <td style="padding:10px;border-bottom:1px solid #e1e5ea;text-align:right">${escapeHtml(money(item.unitPrice))}</td>
      <td style="padding:10px;border-bottom:1px solid #e1e5ea;text-align:right">${escapeHtml(money(item.lineTotal))}</td>
    </tr>`).join('');
  const placedAt = new Date(order.placedAt).toISOString();
  const subject = `New Order Received — Arz Accessories #${order.orderNumber}`;
  const text = [
    subject,
    `Customer: ${order.customerName}`,
    `Phone: ${order.customerPhone}`,
    `Delivery address: ${address}`,
    `Order: ${order.orderNumber}`,
    ...textItems,
    `Products subtotal: ${money(order.subtotal)}`,
    `Shipping fee: ${money(order.shippingFee)}`,
    `Final total: ${money(order.total)}`,
    `Payment method: ${order.paymentMethodLabel}`,
    `Order notes: ${order.customerNote || 'None'}`,
    `Date and time (UTC): ${placedAt}`,
  ].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;color:#111827;max-width:760px;margin:0 auto">
      <header style="background:#000919;color:#fff;padding:22px 26px"><strong>Arz Accessories</strong><div style="margin-top:8px">${escapeHtml(order.orderNumber)}</div></header>
      <main style="padding:24px">
        <h1 style="font-size:20px">New order received</h1>
        <p><strong>Customer:</strong> ${escapeHtml(order.customerName)}<br>
        <strong>Phone:</strong> ${escapeHtml(order.customerPhone)}<br>
        <strong>Delivery address:</strong> ${escapeHtml(address)}<br>
        <strong>Date and time (UTC):</strong> ${escapeHtml(placedAt)}</p>
        <table style="border-collapse:collapse;width:100%;margin:20px 0">
          <thead><tr><th style="text-align:left;padding:10px;border-bottom:2px solid #000919">Product / option</th><th>Qty</th><th style="text-align:right">Unit price</th><th style="text-align:right">Line total</th></tr></thead>
          <tbody>${htmlItems}</tbody>
        </table>
        <p><strong>Products subtotal:</strong> ${escapeHtml(money(order.subtotal))}<br>
        <strong>Shipping fee:</strong> ${escapeHtml(money(order.shippingFee))}<br>
        <strong>Final total:</strong> ${escapeHtml(money(order.total))}<br>
        <strong>Payment:</strong> ${escapeHtml(order.paymentMethodLabel)}<br>
        <strong>Order notes:</strong> ${escapeHtml(order.customerNote || 'None')}</p>
      </main>
    </div>`;
  return { to: ORDER_NOTIFICATION_TO, subject, text, html };
}

export function createSmtpTransport() {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    requireTLS: !env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

async function claimNextNotification(onlyOrderId = null) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT id, order_id, payload_json, attempts
       FROM order_notification_outbox
       WHERE status = 'pending' AND available_at <= CURRENT_TIMESTAMP
         AND (? IS NULL OR order_id = ?)
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`,
      [onlyOrderId, onlyOrderId]
    );
    if (rows.length === 0) return null;
    await conn.execute(
      `UPDATE order_notification_outbox
       SET status = 'sending', locked_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [rows[0].id]
    );
    return rows[0];
  });
}

async function updateFailedNotification(notification, error) {
  const attempts = Number(notification.attempts) + 1;
  const terminal = attempts >= MAX_ATTEMPTS;
  const retryDelaySeconds = Math.min(3600, 30 * (2 ** Math.min(attempts - 1, 7)));
  await execute(
    `UPDATE order_notification_outbox
     SET status = ?, attempts = ?, available_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
         locked_at = NULL, last_error_code = ?
     WHERE id = ?`,
    [
      terminal ? 'failed' : 'pending',
      attempts,
      retryDelaySeconds,
      String(error?.code || 'SMTP_DELIVERY_FAILED').slice(0, 80),
      notification.id,
    ]
  );
  logger.error('Order notification delivery failed', {
    outboxId: Number(notification.id),
    orderId: Number(notification.order_id),
    attempts,
    errorCode: error?.code || 'SMTP_DELIVERY_FAILED',
  });
}

export async function processOrderNotificationQueue({
  transport = null,
  maxMessages = MAX_BATCH_SIZE,
  onlyOrderId = null,
} = {}) {
  if (!transport && !isOrderEmailConfigured()) {
    if (!smtpConfigurationWarningLogged) {
      logger.warn(
        `Order email notifications remain queued for ${ORDER_NOTIFICATION_TO}; configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM in the backend environment to deliver them.`
      );
      smtpConfigurationWarningLogged = true;
    }
    return { status: 'smtp_not_configured', processed: 0 };
  }
  const mailTransport = transport || createSmtpTransport();
  await execute(
    `UPDATE order_notification_outbox
     SET status = 'pending', locked_at = NULL, available_at = CURRENT_TIMESTAMP
     WHERE status = 'sending' AND locked_at < DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 5 MINUTE)`
  );

  let processed = 0;
  while (processed < maxMessages) {
    const notification = await claimNextNotification(onlyOrderId);
    if (!notification) break;
    processed += 1;
    try {
      const email = buildOrderNotificationEmail(JSON.parse(notification.payload_json));
      await mailTransport.sendMail({
        ...email,
        from: env.SMTP_FROM || 'Arz Accessories <no-reply@localhost>',
        messageId: `<arz-order-${notification.order_id}@arz-accessories>`,
      });
      await execute(
        `UPDATE order_notification_outbox
         SET status = 'sent', attempts = attempts + 1, sent_at = CURRENT_TIMESTAMP,
             locked_at = NULL, last_error_code = NULL
         WHERE id = ? AND status = 'sending'`,
        [notification.id]
      );
    } catch (error) {
      await updateFailedNotification(notification, error);
    }
  }
  return { status: 'processed', processed };
}
