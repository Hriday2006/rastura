const db = require('../../db/pool');
const { AppError } = require('../../middleware/error');

async function listShifts() {
  const res = await db.query(
    `SELECT s.id, s.user_id, s.starts_at, s.ends_at,
            u.name AS user_name, u.role AS user_role
     FROM shifts s
     JOIN users u ON u.id = s.user_id
     ORDER BY s.starts_at DESC`
  );
  return res.rows;
}

async function createShift({ user_id, starts_at, ends_at }) {
  const start = new Date(starts_at);
  const end = new Date(ends_at);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new AppError(400, 'Shift end time must be after start time');
  }

  const userRes = await db.query(
    'SELECT id, name, role, is_active FROM users WHERE id = $1',
    [user_id]
  );
  const user = userRes.rows[0];
  if (!user) {
    throw new AppError(404, 'Staff member not found');
  }
  if (user.role === 'CUSTOMER') {
    throw new AppError(400, 'Shifts can only be assigned to staff members');
  }

  const res = await db.query(
    `INSERT INTO shifts (user_id, starts_at, ends_at)
     VALUES ($1, $2, $3)
     RETURNING id, user_id, starts_at, ends_at`,
    [user_id, start.toISOString(), end.toISOString()]
  );
  return {
    ...res.rows[0],
    user_name: user.name,
    user_role: user.role,
  };
}

module.exports = { listShifts, createShift };

