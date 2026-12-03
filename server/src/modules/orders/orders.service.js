const db = require('../../db/pool');
const { AppError } = require('../../middleware/error');
const { emitToRooms } = require('../../sockets');

const ALLOWED_TRANSITIONS = {
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['COOKING', 'CANCELLED'],
  COOKING: ['READY'],
  READY: ['SERVED'],
  // SERVED -> PAID is strictly performed by the payment/billing service
};

async function hydrateOrders(orderRows) {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const itemsRes = await db.query(
    `SELECT oi.id, oi.order_id, oi.menu_item_id, oi.chef_id, oi.quantity,
            oi.unit_price::float AS unit_price,
            mi.name AS item_name, mi.category AS item_category
     FROM order_items oi
     JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE oi.order_id = ANY($1::int[])
     ORDER BY oi.id ASC`,
    [orderIds]
  );

  const byOrder = new Map();
  for (const item of itemsRes.rows) {
    if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, []);
    byOrder.get(item.order_id).push(item);
  }

  return orderRows.map((o) => ({
    ...o,
    items: byOrder.get(o.id) || [],
  }));
}

function assertOrderReadAccess(order, actor) {
  if (actor.role === 'ADMIN' || actor.role === 'CHEF') return;
  if (actor.role === 'CUSTOMER' && order.customer_id === actor.id) return;
  if (actor.role === 'WAITER' && order.effective_waiter_id === actor.id) return;
  throw new AppError(403, 'Access denied');
}

async function listOrders(actor) {
  let query;
  let params = [];

  if (actor.role === 'ADMIN' || actor.role === 'CHEF') {
    query = `
      SELECT o.id, o.table_id, o.customer_id,
             COALESCE(o.waiter_id, dt.waiter_id) AS waiter_id,
             o.status, o.created_at,
             dt.table_no,
             cu.name AS customer_name,
             wu.name AS waiter_name
      FROM orders o
      JOIN dining_tables dt ON dt.id = o.table_id
      LEFT JOIN users cu ON cu.id = o.customer_id
      LEFT JOIN users wu ON wu.id = COALESCE(o.waiter_id, dt.waiter_id)
      ORDER BY o.created_at DESC, o.id DESC`;
  } else if (actor.role === 'WAITER') {
    params = [actor.id];
    query = `
      SELECT o.id, o.table_id, o.customer_id,
             COALESCE(o.waiter_id, dt.waiter_id) AS waiter_id,
             o.status, o.created_at,
             dt.table_no,
             cu.name AS customer_name,
             wu.name AS waiter_name
      FROM orders o
      JOIN dining_tables dt ON dt.id = o.table_id
      LEFT JOIN users cu ON cu.id = o.customer_id
      LEFT JOIN users wu ON wu.id = COALESCE(o.waiter_id, dt.waiter_id)
      WHERE o.waiter_id = $1 OR dt.waiter_id = $1
      ORDER BY o.created_at DESC, o.id DESC`;
  } else {
    params = [actor.id];
    query = `
      SELECT o.id, o.table_id, o.customer_id,
             COALESCE(o.waiter_id, dt.waiter_id) AS waiter_id,
             o.status, o.created_at,
             dt.table_no,
             cu.name AS customer_name,
             wu.name AS waiter_name
      FROM orders o
      JOIN dining_tables dt ON dt.id = o.table_id
      LEFT JOIN users cu ON cu.id = o.customer_id
      LEFT JOIN users wu ON wu.id = COALESCE(o.waiter_id, dt.waiter_id)
      WHERE o.customer_id = $1
      ORDER BY o.created_at DESC, o.id DESC`;
  }

  const res = await db.query(query, params);
  return hydrateOrders(res.rows);
}

async function getOrderById(orderId, actor) {
  const res = await db.query(
    `SELECT o.id, o.table_id, o.customer_id, o.waiter_id,
            COALESCE(o.waiter_id, dt.waiter_id) AS effective_waiter_id,
            o.status, o.created_at,
            dt.table_no,
            cu.name AS customer_name,
            wu.name AS waiter_name
     FROM orders o
     JOIN dining_tables dt ON dt.id = o.table_id
     LEFT JOIN users cu ON cu.id = o.customer_id
     LEFT JOIN users wu ON wu.id = COALESCE(o.waiter_id, dt.waiter_id)
     WHERE o.id = $1`,
    [orderId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new AppError(404, 'Order not found');
  }
  assertOrderReadAccess(row, actor);
  const [hydrated] = await hydrateOrders([row]);
  return hydrated;
}

async function placeOrder({ table_id, table_no, customer_id, items }, actor) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, 'Order must contain at least one item');
  }

  const tableRes = table_id
    ? await db.query(
        'SELECT id, table_no, status, waiter_id FROM dining_tables WHERE id = $1',
        [table_id]
      )
    : await db.query(
        'SELECT id, table_no, status, waiter_id FROM dining_tables WHERE table_no = $1',
        [table_no]
      );

  const table = tableRes.rows[0];
  if (!table) {
    throw new AppError(404, 'Dining table not found');
  }

  if (actor.role === 'WAITER' && table.waiter_id !== actor.id) {
    throw new AppError(403, 'Access denied: table is not assigned to you');
  }

  // Server derives customer_id for customers; walk-in allowed for waiter/admin
  const effectiveCustomerId =
    actor.role === 'CUSTOMER' ? actor.id : (customer_id || null);

  // Merge duplicate menu_item_id quantities cleanly
  const qtyByItem = new Map();
  for (const entry of items) {
    qtyByItem.set(
      entry.menu_item_id,
      (qtyByItem.get(entry.menu_item_id) || 0) + entry.quantity
    );
  }
  const uniqueIds = Array.from(qtyByItem.keys());

  const menuRes = await db.query(
    `SELECT id, name, category, price::float AS price, is_available, is_deleted
     FROM menu_items
     WHERE id = ANY($1::int[])`,
    [uniqueIds]
  );

  const menuMap = new Map(menuRes.rows.map((m) => [m.id, m]));
  for (const menuId of uniqueIds) {
    const m = menuMap.get(menuId);
    if (!m || m.is_deleted) {
      throw new AppError(404, `Menu item ${menuId} not found`);
    }
    if (!m.is_available) {
      throw new AppError(400, `${m.name} is currently unavailable`);
    }
  }

  const client = await db.connect();
  let createdOrder;
  let updatedTable = null;
  try {
    await client.query('BEGIN');
    const orderRes = await client.query(
      `INSERT INTO orders (table_id, customer_id, waiter_id, status)
       VALUES ($1, $2, $3, 'PLACED')
       RETURNING id, table_id, customer_id, waiter_id, status, created_at`,
      [table.id, effectiveCustomerId, table.waiter_id]
    );
    createdOrder = orderRes.rows[0];

    const insertedItems = [];
    for (const [menuItemId, quantity] of qtyByItem.entries()) {
      const m = menuMap.get(menuItemId);
      const itemRes = await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price)
         VALUES ($1, $2, $3, $4)
         RETURNING id, order_id, menu_item_id, chef_id, quantity, unit_price::float AS unit_price`,
        [createdOrder.id, menuItemId, quantity, m.price]
      );
      insertedItems.push({
        ...itemRes.rows[0],
        item_name: m.name,
        item_category: m.category,
      });
    }

    if (table.status === 'FREE' || table.status === 'RESERVED') {
      const tblRes = await client.query(
        `UPDATE dining_tables SET status = 'OCCUPIED'
         WHERE id = $1
         RETURNING id, table_no, capacity, status, waiter_id`,
        [table.id]
      );
      updatedTable = tblRes.rows[0];
    }

    await client.query('COMMIT');
    createdOrder = {
      ...createdOrder,
      table_no: table.table_no,
      items: insertedItems,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  emitToRooms('role:CHEF', 'order:new', createdOrder);
  if (updatedTable) {
    emitToRooms(['role:WAITER', 'role:ADMIN'], 'table:status', updatedTable);
  }
  return createdOrder;
}

async function updateOrderStatus(orderId, targetStatus, actor) {
  const existingRes = await db.query(
    `SELECT o.id, o.table_id, o.customer_id,
            COALESCE(o.waiter_id, dt.waiter_id) AS waiter_id,
            o.status, dt.table_no
     FROM orders o
     JOIN dining_tables dt ON dt.id = o.table_id
     WHERE o.id = $1`,
    [orderId]
  );
  const order = existingRes.rows[0];
  if (!order) {
    throw new AppError(404, 'Order not found');
  }

  const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(targetStatus)) {
    throw new AppError(
      400,
      `Invalid order transition from ${order.status} to ${targetStatus}`
    );
  }

  // Enforce role and ownership per transition
  if (['ACCEPTED', 'COOKING', 'READY'].includes(targetStatus)) {
    if (actor.role !== 'CHEF') {
      throw new AppError(403, 'Only chefs can update kitchen order progress');
    }
  } else if (targetStatus === 'SERVED') {
    if (actor.role !== 'WAITER' || order.waiter_id !== actor.id) {
      throw new AppError(403, 'Only the assigned waiter can mark an order served');
    }
  } else if (targetStatus === 'CANCELLED') {
    const canCancel =
      actor.role === 'ADMIN' ||
      (actor.role === 'WAITER' && order.waiter_id === actor.id) ||
      (actor.role === 'CUSTOMER' && order.customer_id === actor.id);
    if (!canCancel) {
      throw new AppError(403, 'Access denied');
    }
  }

  // Conditional update ensures two users cannot move the same order concurrently
  const updateRes = await db.query(
    `UPDATE orders
     SET status = $1
     WHERE id = $2 AND status = $3
     RETURNING id, table_id, customer_id, waiter_id, status, created_at`,
    [targetStatus, orderId, order.status]
  );
  if (updateRes.rows.length === 0) {
    throw new AppError(409, 'Order status was updated concurrently; please retry');
  }

  if (targetStatus === 'COOKING') {
    await db.query(
      'UPDATE order_items SET chef_id = $1 WHERE order_id = $2 AND chef_id IS NULL',
      [actor.id, orderId]
    );
  }

  const [updatedOrder] = await hydrateOrders([
    { ...updateRes.rows[0], table_no: order.table_no, waiter_id: order.waiter_id },
  ]);

  const statusPayload = {
    orderId: updatedOrder.id,
    status: updatedOrder.status,
    table_no: updatedOrder.table_no,
    order: updatedOrder,
  };

  const rooms = [`order:${updatedOrder.id}`, 'role:CHEF', 'role:ADMIN'];
  if (order.waiter_id) {
    rooms.push(`user:${order.waiter_id}`);
  }
  emitToRooms(rooms, 'order:status', statusPayload);

  if (targetStatus === 'READY' && order.waiter_id) {
    emitToRooms(`user:${order.waiter_id}`, 'order:ready', {
      orderId: updatedOrder.id,
      table_id: updatedOrder.table_id,
      table_no: updatedOrder.table_no,
      order: updatedOrder,
    });
  }

  return updatedOrder;
}

module.exports = {
  listOrders,
  getOrderById,
  placeOrder,
  updateOrderStatus,
  ALLOWED_TRANSITIONS,
};

