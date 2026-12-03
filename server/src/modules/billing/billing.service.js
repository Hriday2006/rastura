const db = require('../../db/pool');
const env = require('../../config/env');
const { AppError } = require('../../middleware/error');
const { emitToRooms } = require('../../sockets');

function roundCurrency(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

async function fetchOrderForBilling(orderId, client = db) {
  const orderRes = await client.query(
    `SELECT o.id, o.table_id, o.customer_id,
            COALESCE(o.waiter_id, dt.waiter_id) AS waiter_id,
            o.status, o.created_at, dt.table_no
     FROM orders o
     JOIN dining_tables dt ON dt.id = o.table_id
     WHERE o.id = $1`,
    [orderId]
  );
  const order = orderRes.rows[0];
  if (!order) {
    throw new AppError(404, 'Order not found');
  }

  const itemsRes = await client.query(
    `SELECT oi.id, oi.menu_item_id, oi.quantity, oi.unit_price::float AS unit_price,
            mi.name AS item_name
     FROM order_items oi
     JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE oi.order_id = $1
     ORDER BY oi.id ASC`,
    [orderId]
  );

  const paymentsRes = await client.query(
    `SELECT id, order_id, amount::float AS amount, method, paid_at
     FROM payments
     WHERE order_id = $1
     ORDER BY paid_at ASC, id ASC`,
    [orderId]
  );

  const subtotal = roundCurrency(
    itemsRes.rows.reduce((sum, item) => sum + item.unit_price * item.quantity, 0)
  );
  const taxRate = env.TAX_RATE;
  const taxAmount = roundCurrency(subtotal * taxRate);
  const total = roundCurrency(subtotal + taxAmount);
  const paidAmount = roundCurrency(
    paymentsRes.rows.reduce((sum, p) => sum + p.amount, 0)
  );
  const balanceDue = roundCurrency(Math.max(0, total - paidAmount));

  return {
    order,
    items: itemsRes.rows,
    payments: paymentsRes.rows,
    subtotal,
    taxRate,
    taxAmount,
    total,
    paidAmount,
    balanceDue,
  };
}

function assertBillAccess(order, actor) {
  if (actor.role === 'ADMIN') return;
  if (actor.role === 'WAITER' && order.waiter_id === actor.id) return;
  if (actor.role === 'CUSTOMER' && order.customer_id === actor.id) return;
  throw new AppError(403, 'Access denied');
}

async function getBill(orderId, actor) {
  const billData = await fetchOrderForBilling(orderId);
  assertBillAccess(billData.order, actor);

  return {
    orderId: billData.order.id,
    tableId: billData.order.table_id,
    tableNo: billData.order.table_no,
    status: billData.order.status,
    items: billData.items,
    subtotal: billData.subtotal,
    taxRate: billData.taxRate,
    taxAmount: billData.taxAmount,
    total: billData.total,
    paidAmount: billData.paidAmount,
    balanceDue: billData.balanceDue,
    payments: billData.payments,
  };
}

async function recordPayment(orderId, { amount, method }, actor) {
  const client = await db.connect();
  let result;
  let becamePaid = false;
  let orderMeta;

  try {
    await client.query('BEGIN');
    // Lock order row to serialize concurrent split payments
    await client.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [orderId]);

    const billData = await fetchOrderForBilling(orderId, client);
    orderMeta = billData.order;

    if (
      actor.role !== 'ADMIN' &&
      !(actor.role === 'WAITER' && orderMeta.waiter_id === actor.id)
    ) {
      throw new AppError(403, 'Only admin or the assigned waiter can record payment');
    }

    if (orderMeta.status === 'CANCELLED') {
      throw new AppError(400, 'Cannot record payment for a cancelled order');
    }
    if (orderMeta.status === 'PAID') {
      throw new AppError(400, 'Order is already fully paid');
    }
    if (orderMeta.status !== 'SERVED') {
      throw new AppError(400, 'Order must be SERVED before recording payment');
    }

    const roundedAmount = roundCurrency(amount);
    if (roundedAmount <= 0) {
      throw new AppError(400, 'Payment amount must be positive');
    }
    if (roundedAmount > roundCurrency(billData.balanceDue + 0.01)) {
      throw new AppError(
        400,
        `Payment exceeds balance due (${billData.balanceDue.toFixed(2)})`
      );
    }

    const payRes = await client.query(
      `INSERT INTO payments (order_id, amount, method)
       VALUES ($1, $2, $3)
       RETURNING id, order_id, amount::float AS amount, method, paid_at`,
      [orderId, roundedAmount, method]
    );
    const payment = payRes.rows[0];

    const newPaidAmount = roundCurrency(billData.paidAmount + roundedAmount);
    const newBalanceDue = roundCurrency(Math.max(0, billData.total - newPaidAmount));

    let finalStatus = orderMeta.status;
    if (newPaidAmount >= billData.total - 0.005) {
      const updRes = await client.query(
        `UPDATE orders SET status = 'PAID'
         WHERE id = $1 AND status = 'SERVED'
         RETURNING status`,
        [orderId]
      );
      if (updRes.rows.length > 0) {
        finalStatus = 'PAID';
        becamePaid = true;
      }
    }

    await client.query('COMMIT');
    result = {
      payment,
      bill: {
        orderId,
        tableId: orderMeta.table_id,
        tableNo: orderMeta.table_no,
        status: finalStatus,
        subtotal: billData.subtotal,
        taxRate: billData.taxRate,
        taxAmount: billData.taxAmount,
        total: billData.total,
        paidAmount: newPaidAmount,
        balanceDue: newBalanceDue,
        payments: [...billData.payments, payment],
      },
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  if (becamePaid) {
    const rooms = [`order:${orderId}`, 'role:ADMIN'];
    if (orderMeta.waiter_id) rooms.push(`user:${orderMeta.waiter_id}`);
    emitToRooms(rooms, 'order:status', {
      orderId,
      status: 'PAID',
      table_no: orderMeta.table_no,
    });
  }

  return result;
}

module.exports = { getBill, recordPayment };

