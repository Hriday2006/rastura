const QRCode = require('qrcode');
const db = require('../../db/pool');
const env = require('../../config/env');
const { AppError } = require('../../middleware/error');
const { emitToRooms } = require('../../sockets');

async function attachQrCode(table) {
  const qrUrl = `${env.CLIENT_ORIGIN}/menu?table=${table.table_no}`;
  const qr_code_data_url = await QRCode.toDataURL(qrUrl, {
    width: 220,
    margin: 1,
  });
  return { ...table, qr_url: qrUrl, qr_code_data_url };
}

async function listTables({ includeQr = true } = {}) {
  const res = await db.query(
    `SELECT dt.id, dt.table_no, dt.capacity, dt.status, dt.waiter_id,
            u.name AS waiter_name
     FROM dining_tables dt
     LEFT JOIN users u ON u.id = dt.waiter_id
     ORDER BY dt.table_no ASC`
  );
  if (!includeQr) return res.rows;
  return Promise.all(res.rows.map(attachQrCode));
}

async function createTable({ table_no, capacity, waiter_id = null }) {
  if (waiter_id !== null && waiter_id !== undefined) {
    const waiterRes = await db.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'WAITER' AND is_active = TRUE",
      [waiter_id]
    );
    if (waiterRes.rows.length === 0) {
      throw new AppError(400, 'Assigned user must be an active waiter');
    }
  }

  const res = await db.query(
    `INSERT INTO dining_tables (table_no, capacity, status, waiter_id)
     VALUES ($1, $2, 'FREE', $3)
     RETURNING id, table_no, capacity, status, waiter_id`,
    [table_no, capacity, waiter_id]
  );
  const table = await attachQrCode(res.rows[0]);
  emitToRooms(['role:WAITER', 'role:ADMIN'], 'table:status', table);
  return table;
}

async function updateTable(id, { capacity, waiter_id }) {
  const fields = [];
  const values = [];
  let idx = 1;

  if (capacity !== undefined) {
    fields.push(`capacity = $${idx++}`);
    values.push(capacity);
  }
  if (waiter_id !== undefined) {
    if (waiter_id !== null) {
      const waiterRes = await db.query(
        "SELECT id FROM users WHERE id = $1 AND role = 'WAITER' AND is_active = TRUE",
        [waiter_id]
      );
      if (waiterRes.rows.length === 0) {
        throw new AppError(400, 'Assigned user must be an active waiter');
      }
    }
    fields.push(`waiter_id = $${idx++}`);
    values.push(waiter_id);
  }

  if (fields.length === 0) {
    throw new AppError(400, 'No fields provided to update');
  }

  values.push(id);
  const res = await db.query(
    `UPDATE dining_tables SET ${fields.join(', ')}
     WHERE id = $${idx}
     RETURNING id, table_no, capacity, status, waiter_id`,
    values
  );
  if (res.rows.length === 0) {
    throw new AppError(404, 'Table not found');
  }
  const table = res.rows[0];
  emitToRooms(['role:WAITER', 'role:ADMIN'], 'table:status', table);
  return table;
}

async function updateTableStatus(id, status, actor) {
  const existing = await db.query(
    'SELECT id, table_no, capacity, status, waiter_id FROM dining_tables WHERE id = $1',
    [id]
  );
  const table = existing.rows[0];
  if (!table) {
    throw new AppError(404, 'Table not found');
  }

  // Waiter can only update status for assigned tables
  if (actor.role === 'WAITER' && table.waiter_id !== actor.id) {
    throw new AppError(403, 'Access denied: table is not assigned to you');
  }

  const res = await db.query(
    `UPDATE dining_tables
     SET status = $1
     WHERE id = $2
     RETURNING id, table_no, capacity, status, waiter_id`,
    [status, id]
  );
  const updated = res.rows[0];
  emitToRooms(['role:WAITER', 'role:ADMIN'], 'table:status', updated);
  return updated;
}

module.exports = { listTables, createTable, updateTable, updateTableStatus };

