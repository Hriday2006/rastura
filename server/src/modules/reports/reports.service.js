const db = require('../../db/pool');

async function getSalesReport() {
  const dailyRes = await db.query(
    `SELECT DATE(p.paid_at)::text AS day,
            COUNT(DISTINCT p.order_id)::int AS orders_paid,
            COALESCE(SUM(p.amount), 0)::float AS revenue
     FROM payments p
     GROUP BY DATE(p.paid_at)
     ORDER BY day DESC
     LIMIT 14`
  );

  const methodRes = await db.query(
    `SELECT method,
            COUNT(*)::int AS count,
            COALESCE(SUM(amount), 0)::float AS total
     FROM payments
     GROUP BY method
     ORDER BY total DESC`
  );

  const topItemsRes = await db.query(
    `SELECT mi.id, mi.name, mi.category,
            COALESCE(SUM(oi.quantity), 0)::int AS units_sold,
            COALESCE(SUM(oi.quantity * oi.unit_price), 0)::float AS gross_sales
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE o.status <> 'CANCELLED'
     GROUP BY mi.id, mi.name, mi.category
     ORDER BY units_sold DESC, gross_sales DESC
     LIMIT 10`
  );

  const summaryRes = await db.query(
    `SELECT
       (SELECT COALESCE(SUM(amount), 0)::float FROM payments WHERE DATE(paid_at) = CURRENT_DATE) AS today_revenue,
       (SELECT COALESCE(SUM(amount), 0)::float FROM payments) AS total_revenue,
       (SELECT COUNT(*)::int FROM orders WHERE status <> 'CANCELLED') AS total_orders,
       (SELECT COUNT(*)::int FROM orders WHERE status = 'PAID') AS paid_orders`
  );

  return {
    summary: summaryRes.rows[0] || {
      today_revenue: 0,
      total_revenue: 0,
      total_orders: 0,
      paid_orders: 0,
    },
    dailySales: dailyRes.rows,
    paymentMethods: methodRes.rows,
    topItems: topItemsRes.rows,
  };
}

module.exports = { getSalesReport };

