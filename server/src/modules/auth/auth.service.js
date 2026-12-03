const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../db/pool');
const env = require('../../config/env');
const { AppError } = require('../../middleware/error');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signAccessToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

async function createRefreshToken(userId, client = db) {
  const rawToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
  );
  await client.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt]
  );
  return { rawToken, expiresAt };
}

function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    is_active: row.is_active,
    ...(row.speciality !== undefined ? { speciality: row.speciality } : {}),
  };
}

async function registerCustomer({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await db.query(
    'SELECT id FROM users WHERE email = $1',
    [normalizedEmail]
  );
  if (existing.rows.length > 0) {
    throw new AppError(409, 'Email already registered');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  // Role is fixed to CUSTOMER by the server
  const res = await db.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, 'CUSTOMER', TRUE)
     RETURNING id, name, email, role, is_active`,
    [name.trim(), normalizedEmail, passwordHash]
  );
  const user = sanitizeUser(res.rows[0]);
  const accessToken = signAccessToken(user);
  const refresh = await createRefreshToken(user.id);
  return { user, accessToken, refresh };
}

async function login({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const res = await db.query(
    `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.is_active, cp.speciality
     FROM users u
     LEFT JOIN chef_profiles cp ON cp.user_id = u.id
     WHERE u.email = $1`,
    [normalizedEmail]
  );
  const userRow = res.rows[0];
  if (!userRow) {
    throw new AppError(401, 'Invalid email or password');
  }
  if (!userRow.is_active) {
    throw new AppError(403, 'Account is deactivated');
  }

  const valid = await bcrypt.compare(password, userRow.password_hash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password');
  }

  const user = sanitizeUser(userRow);
  const accessToken = signAccessToken(user);
  const refresh = await createRefreshToken(user.id);
  return { user, accessToken, refresh };
}

async function refreshSession(rawToken) {
  if (!rawToken) {
    throw new AppError(401, 'Refresh token missing');
  }
  const tokenHash = hashToken(rawToken);
  const res = await db.query(
    `SELECT rt.id AS token_id, rt.user_id, rt.expires_at, rt.revoked_at,
            u.id, u.name, u.email, u.role, u.is_active, cp.speciality
     FROM refresh_tokens rt
     JOIN users u ON u.id = rt.user_id
     LEFT JOIN chef_profiles cp ON cp.user_id = u.id
     WHERE rt.token_hash = $1`,
    [tokenHash]
  );

  const row = res.rows[0];
  if (!row || row.revoked_at || new Date(row.expires_at) <= new Date()) {
    throw new AppError(401, 'Refresh token invalid or expired');
  }
  if (!row.is_active) {
    throw new AppError(403, 'Account is deactivated');
  }

  // Rotate refresh token
  await db.query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1',
    [row.token_id]
  );
  const user = sanitizeUser(row);
  const accessToken = signAccessToken(user);
  const refresh = await createRefreshToken(user.id);
  return { user, accessToken, refresh };
}

async function logout(rawToken) {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await db.query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
    [tokenHash]
  );
}

async function getMe(userId) {
  const res = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, cp.speciality
     FROM users u
     LEFT JOIN chef_profiles cp ON cp.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new AppError(404, 'User not found');
  }
  return sanitizeUser(row);
}

module.exports = {
  registerCustomer,
  login,
  refreshSession,
  logout,
  getMe,
  hashToken,
  signAccessToken,
};
