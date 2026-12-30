import { execute } from '../config/database.js';

const SALES_STATUSES = "('confirmed', 'processing', 'shipped', 'delivered')";

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function resolveDateRange({ from, to } = {}) {
  const end = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
  const start = from ? new Date(`${from}T00:00:00.000Z`) : new Date(end.getTime() - 29 * 86400000);
  return {
    from: isoDate(start),
    to: isoDate(end),
  };
}

export async function getDashboardSummary() {
  const [orders, revenue, products, inventory] = await Promise.all([
    execute(
      `SELECT COUNT(*) AS all_orders,
         SUM(order_status = 'pending') AS pending_orders,
         SUM(DATE(placed_at) = CURDATE()) AS today_orders
       FROM orders`
    ),
    execute(
      `SELECT COALESCE(SUM(total), 0) AS revenue_30d
       FROM orders
       WHERE order_status <> 'cancelled'
         AND placed_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`
    ),
    execute(
      `SELECT COUNT(*) AS active_products
       FROM products
       WHERE status = 'active' AND is_active = 1 AND deleted_at IS NULL`
    ),
    execute(
      `SELECT
         (SELECT COUNT(*) FROM products
          WHERE track_inventory = 1 AND has_variants = 0 AND stock_quantity = 0
            AND status <> 'archived' AND deleted_at IS NULL) +
         (SELECT COUNT(*) FROM product_variants pv
          JOIN products p ON p.id = pv.product_id
          WHERE pv.track_inventory = 1 AND pv.is_active = 1 AND pv.stock_quantity = 0
            AND p.status <> 'archived' AND p.deleted_at IS NULL) AS out_of_stock`
    ),
  ]);
  return {
    totalOrders: Number(orders[0].all_orders || 0),
    pendingOrders: Number(orders[0].pending_orders || 0),
    ordersToday: Number(orders[0].today_orders || 0),
    revenueLast30Days: Number(revenue[0].revenue_30d || 0),
    activeProducts: Number(products[0].active_products || 0),
    outOfStockItems: Number(inventory[0].out_of_stock || 0),
  };
}

export async function getSalesAnalytics({ from, to, groupBy = 'day' } = {}) {
  const range = resolveDateRange({ from, to });
  const format = groupBy === 'month' ? '%Y-%m' : '%Y-%m-%d';
  const rows = await execute(
    `SELECT DATE_FORMAT(o.placed_at, '${format}') AS period,
       COUNT(*) AS orders_count,
       SUM(o.total) AS revenue,
       COALESCE(SUM(costs.cost_total), 0) AS cost_of_goods,
       COALESCE(SUM(costs.unpriced_items), 0) AS unpriced_items
     FROM orders o
     LEFT JOIN (
       SELECT order_id,
         SUM(quantity * COALESCE(cost_price, 0)) AS cost_total,
         SUM(CASE WHEN cost_price IS NULL THEN quantity ELSE 0 END) AS unpriced_items
       FROM order_items
       GROUP BY order_id
     ) costs ON costs.order_id = o.id
     WHERE o.order_status IN ${SALES_STATUSES}
       AND o.placed_at >= ? AND o.placed_at <= ?
     GROUP BY period
     ORDER BY period ASC`,
    [`${range.from} 00:00:00`, `${range.to} 23:59:59`]
  );
  const totals = rows.reduce(
    (result, row) => {
      result.revenue += Number(row.revenue || 0);
      result.costOfGoods += Number(row.cost_of_goods || 0);
      result.unpricedItems += Number(row.unpriced_items || 0);
      result.orderCount += Number(row.orders_count || 0);
      return result;
    },
    { revenue: 0, costOfGoods: 0, unpricedItems: 0, orderCount: 0 }
  );
  return {
    range,
    groupBy,
    totals: {
      ...totals,
      grossProfit: totals.unpricedItems === 0 ? totals.revenue - totals.costOfGoods : null,
    },
    series: rows.map((row) => ({
      period: row.period,
      orderCount: Number(row.orders_count),
      revenue: Number(row.revenue || 0),
      costOfGoods: Number(row.cost_of_goods || 0),
      unpricedItems: Number(row.unpriced_items || 0),
      grossProfit:
        Number(row.unpriced_items || 0) === 0
          ? Number(row.revenue || 0) - Number(row.cost_of_goods || 0)
          : null,
    })),
  };
}
