const bcrypt = require('bcryptjs');
const db = require('./pool');
const { initDb } = require('./init');

async function seed() {
  await initDb();

  const adminPass = await bcrypt.hash('Admin@123', 10);
  const chefPass = await bcrypt.hash('Chef@123', 10);
  const waiterPass = await bcrypt.hash('Waiter@123', 10);
  const customerPass = await bcrypt.hash('Customer@123', 10);

  const upsertUser = async (name, email, passwordHash, role) => {
    const res = await db.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name, email, role`,
      [name, email.toLowerCase(), passwordHash, role]
    );
    return res.rows[0];
  };

  const admin = await upsertUser('Aarav Mehta', 'admin@restaurant.local', adminPass, 'ADMIN');
  const chef1 = await upsertUser('Marco Rossi', 'chef1@restaurant.local', chefPass, 'CHEF');
  const chef2 = await upsertUser('Priya Nair', 'chef2@restaurant.local', chefPass, 'CHEF');
  const waiter1 = await upsertUser('Liam Chen', 'waiter1@restaurant.local', waiterPass, 'WAITER');
  const waiter2 = await upsertUser('Sofia Alvarez', 'waiter2@restaurant.local', waiterPass, 'WAITER');
  const customer = await upsertUser('Maya Kapoor', 'customer@restaurant.local', customerPass, 'CUSTOMER');

  await db.query(
    `INSERT INTO chef_profiles (user_id, speciality)
     VALUES ($1, 'Wood-Fired Mains & Pasta'), ($2, 'Tandoor & Grills')
     ON CONFLICT (user_id) DO UPDATE SET speciality = EXCLUDED.speciality`,
    [chef1.id, chef2.id]
  );

  // Tables 1..8 assigned to waiters
  const tables = [
    [1, 2, waiter1.id],
    [2, 2, waiter1.id],
    [3, 4, waiter1.id],
    [4, 4, waiter1.id],
    [5, 4, waiter2.id],
    [6, 6, waiter2.id],
    [7, 6, waiter2.id],
    [8, 8, waiter2.id],
  ];

  for (const [tableNo, capacity, waiterId] of tables) {
    await db.query(
      `INSERT INTO dining_tables (table_no, capacity, status, waiter_id)
       VALUES ($1, $2, 'FREE', $3)
       ON CONFLICT (table_no) DO NOTHING`,
      [tableNo, capacity, waiterId]
    );
  }

  // Seed menu items if empty
  const existingMenu = await db.query('SELECT COUNT(*)::int AS count FROM menu_items');
  if (existingMenu.rows[0].count === 0) {
    const items = [
      ['Truffle Arancini', 'Starters', 11.50],
      ['Crispy Calamari', 'Starters', 13.00],
      ['Burrata & Heirloom Tomato', 'Starters', 14.50],
      ['Wood-Fired Margherita', 'Mains', 16.00],
      ['Wild Mushroom Risotto', 'Mains', 21.00],
      ['Herb-Crusted Salmon', 'Mains', 26.50],
      ['Chargrilled Lamb Chops', 'Mains', 29.00],
      ['Tiramisu Classico', 'Desserts', 9.50],
      ['Dark Chocolate Fondant', 'Desserts', 10.50],
      ['Yuzu Basil Lemonade', 'Drinks', 6.00],
      ['Espresso Martini (Zero-Proof)', 'Drinks', 8.50],
    ];
    for (const [name, category, price] of items) {
      await db.query(
        `INSERT INTO menu_items (name, category, price, is_available)
         VALUES ($1, $2, $3, TRUE)`,
        [name, category, price]
      );
    }
  }

  // Seed sample shifts for today if empty
  const existingShifts = await db.query('SELECT COUNT(*)::int AS count FROM shifts');
  if (existingShifts.rows[0].count === 0) {
    const start = new Date();
    start.setHours(10, 0, 0, 0);
    const end = new Date();
    end.setHours(22, 0, 0, 0);
    for (const staff of [chef1, chef2, waiter1, waiter2]) {
      await db.query(
        `INSERT INTO shifts (user_id, starts_at, ends_at) VALUES ($1, $2, $3)`,
        [staff.id, start.toISOString(), end.toISOString()]
      );
    }
  }

  console.log('Seed completed:', {
    admin: admin.email,
    chefs: [chef1.email, chef2.email],
    waiters: [waiter1.email, waiter2.email],
    customer: customer.email,
  });
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seed };

