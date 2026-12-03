const bcrypt = require('bcryptjs');
const db = require('../../db/pool');
const { AppError } = require('../../middleware/error');

async function listUsers(roleFilter) {
  const params = [];
  let where = '';
  if (roleFilter) {
    params.push(roleFilter);
    where = 'WHERE u.role = $1';
  }
  const res = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, u.created_at, cp.speciality
     FROM users u
     LEFT JOIN chef_profiles cp ON cp.user_id = u.id
     ${where}
     ORDER BY u.id ASC`,
    params
  );
  return res.rows;
}

async function createStaff({ name, email, password, role, speciality }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await db.query(
    'SELECT id FROM users WHERE email = $1',
    [normalizedEmail]
  );
  if (existing.rows.length > 0) {
    throw new AppError(409, 'Email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id, name, email, role, is_active, created_at`,
      [name.trim(), normalizedEmail, passwordHash, role]
    );
    const user = res.rows[0];
    if (role === 'CHEF') {
      await client.query(
        `INSERT INTO chef_profiles (user_id, speciality)
         VALUES ($1, $2)`,
        [user.id, speciality || null]
      );
      user.speciality = speciality || null;
    }
    await client.query('COMMIT');
    return user;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function updateUser(id, updates, actingAdminId) {
  const existing = await db.query(
    'SELECT id, role, is_active FROM users WHERE id = $1',
    [id]
  );
  if (existing.rows.length === 0) {
    throw new AppError(404, 'User not found');
  }
  if (id === actingAdminId && updates.is_active === false) {
    throw new AppError(400, 'Cannot deactivate your own admin account');
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const fields = [];
    const values = [];
    let idx = 1;

    if (updates.name !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(updates.name.trim());
    }
    if (updates.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(updates.is_active);
    }
    if (updates.role !== undefined) {
      fields.push(`role = $${idx++}`);
      values.push(updates.role);
    }

    let user;
    if (fields.length > 0) {
      values.push(id);
      const res = await client.query(
        `UPDATE users SET ${fields.join(', ')}
         WHERE id = $${idx}
         RETURNING id, name, email, role, is_active`,
        values
      );
      user = res.rows[0];
    } else {
      const res = await client.query(
        'SELECT id, name, email, role, is_active FROM users WHERE id = $1',
        [id]
      );
      user = res.rows[0];
    }

    if (updates.speciality !== undefined && user.role === 'CHEF') {
      await client.query(
        `INSERT INTO chef_profiles (user_id, speciality)
         VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET speciality = EXCLUDED.speciality`,
        [id, updates.speciality]
      );
      user.speciality = updates.speciality;
    }

    // Revoke all active refresh tokens when staff is deactivated
    if (updates.is_active === false) {
      await client.query(
        'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [id]
      );
    }

    await client.query('COMMIT');
    return user;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { listUsers, createStaff, updateUser };

