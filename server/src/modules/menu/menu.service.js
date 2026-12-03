const db = require('../../db/pool');
const { AppError } = require('../../middleware/error');
const { emitToRooms } = require('../../sockets');

async function listMenu({ category } = {}) {
  const params = [];
  let categoryClause = '';
  if (category) {
    params.push(category);
    categoryClause = 'AND category = $1';
  }
  const res = await db.query(
    `SELECT id, name, category, price::float AS price, is_available
     FROM menu_items
     WHERE is_deleted = FALSE ${categoryClause}
     ORDER BY category ASC, id ASC`,
    params
  );
  return res.rows;
}

async function createItem({ name, category, price, is_available = true }) {
  const res = await db.query(
    `INSERT INTO menu_items (name, category, price, is_available)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, category, price::float AS price, is_available`,
    [name.trim(), category.trim(), price, is_available]
  );
  return res.rows[0];
}

async function updateItem(id, updates) {
  const fields = [];
  const values = [];
  let idx = 1;

  if (updates.name !== undefined) {
    fields.push(`name = $${idx++}`);
    values.push(updates.name.trim());
  }
  if (updates.category !== undefined) {
    fields.push(`category = $${idx++}`);
    values.push(updates.category.trim());
  }
  if (updates.price !== undefined) {
    fields.push(`price = $${idx++}`);
    values.push(updates.price);
  }
  if (updates.is_available !== undefined) {
    fields.push(`is_available = $${idx++}`);
    values.push(updates.is_available);
  }

  if (fields.length === 0) {
    throw new AppError(400, 'No fields provided to update');
  }

  values.push(id);
  const res = await db.query(
    `UPDATE menu_items SET ${fields.join(', ')}
     WHERE id = $${idx} AND is_deleted = FALSE
     RETURNING id, name, category, price::float AS price, is_available`,
    values
  );
  if (res.rows.length === 0) {
    throw new AppError(404, 'Menu item not found');
  }
  const item = res.rows[0];
  if (updates.is_available !== undefined) {
    emitToRooms('all', 'menu:availability', {
      id: item.id,
      is_available: item.is_available,
      item,
    });
  }
  return item;
}

async function softDeleteItem(id) {
  const res = await db.query(
    `UPDATE menu_items
     SET is_deleted = TRUE, is_available = FALSE
     WHERE id = $1 AND is_deleted = FALSE
     RETURNING id`,
    [id]
  );
  if (res.rows.length === 0) {
    throw new AppError(404, 'Menu item not found');
  }
  emitToRooms('all', 'menu:availability', { id, is_available: false, deleted: true });
  return { id, deleted: true };
}

async function setAvailability(id, isAvailable) {
  const res = await db.query(
    `UPDATE menu_items
     SET is_available = $1
     WHERE id = $2 AND is_deleted = FALSE
     RETURNING id, name, category, price::float AS price, is_available`,
    [isAvailable, id]
  );
  if (res.rows.length === 0) {
    throw new AppError(404, 'Menu item not found');
  }
  const item = res.rows[0];
  emitToRooms('all', 'menu:availability', {
    id: item.id,
    is_available: item.is_available,
    item,
  });
  return item;
}

module.exports = {
  listMenu,
  createItem,
  updateItem,
  softDeleteItem,
  setAvailability,
};

