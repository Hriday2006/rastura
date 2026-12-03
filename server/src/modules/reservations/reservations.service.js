const db = require('../../db/pool');
const { AppError } = require('../../middleware/error');

async function listBookableTables() {
  const res = await db.query(
    `SELECT id, table_no, capacity, status
     FROM dining_tables
     ORDER BY table_no ASC`
  );
  return res.rows;
}

async function listReservations(actor) {
  const params = [];
  let where = '';
  if (actor.role === 'CUSTOMER') {
    params.push(actor.id);
    where = 'WHERE r.customer_id = $1';
  }
  const res = await db.query(
    `SELECT r.id, r.table_id, r.customer_id, r.starts_at, r.ends_at, r.status,
            dt.table_no, dt.capacity,
            u.name AS customer_name
     FROM reservations r
     JOIN dining_tables dt ON dt.id = r.table_id
     JOIN users u ON u.id = r.customer_id
     ${where}
     ORDER BY r.starts_at ASC`,
    params
  );
  return res.rows;
}

async function createReservation({ table_id, customer_id, starts_at, ends_at }, actor) {
  const start = new Date(starts_at);
  const end = new Date(ends_at);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new AppError(400, 'Reservation end time must be after start time');
  }

  // Never trust client customer_id when a customer books for themselves
  const effectiveCustomerId =
    actor.role === 'CUSTOMER' ? actor.id : (customer_id || actor.id);

  const tableRes = await db.query(
    'SELECT id, table_no, capacity FROM dining_tables WHERE id = $1',
    [table_id]
  );
  const table = tableRes.rows[0];
  if (!table) {
    throw new AppError(404, 'Dining table not found');
  }

  // Service-level overlap guard (backed by PostgreSQL EXCLUDE USING gist)
  const overlapRes = await db.query(
    `SELECT id FROM reservations
     WHERE table_id = $1
       AND status = 'BOOKED'
       AND starts_at < $3
       AND ends_at > $2`,
    [table_id, start.toISOString(), end.toISOString()]
  );
  if (overlapRes.rows.length > 0) {
    throw new AppError(409, 'Time slot overlaps an existing booking');
  }

  const res = await db.query(
    `INSERT INTO reservations (table_id, customer_id, starts_at, ends_at, status)
     VALUES ($1, $2, $3, $4, 'BOOKED')
     RETURNING id, table_id, customer_id, starts_at, ends_at, status`,
    [table_id, effectiveCustomerId, start.toISOString(), end.toISOString()]
  );

  return {
    ...res.rows[0],
    table_no: table.table_no,
    capacity: table.capacity,
  };
}

async function cancelReservation(id, actor) {
  const existing = await db.query(
    'SELECT id, customer_id, status FROM reservations WHERE id = $1',
    [id]
  );
  const reservation = existing.rows[0];
  if (!reservation) {
    throw new AppError(404, 'Reservation not found');
  }
  if (actor.role === 'CUSTOMER' && reservation.customer_id !== actor.id) {
    throw new AppError(403, 'Access denied');
  }
  if (reservation.status !== 'BOOKED') {
    throw new AppError(400, 'Only active bookings can be cancelled');
  }

  const res = await db.query(
    `UPDATE reservations
     SET status = 'CANCELLED'
     WHERE id = $1 AND status = 'BOOKED'
     RETURNING id, table_id, customer_id, starts_at, ends_at, status`,
    [id]
  );
  return res.rows[0];
}

module.exports = {
  listBookableTables,
  listReservations,
  createReservation,
  cancelReservation,
};

