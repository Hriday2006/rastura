const bcrypt = require('bcryptjs');

/**
 * Full-featured in-memory PostgreSQL adapter for local development/demo
 * when a PostgreSQL instance is not running. Seeded with the standard
 * demo accounts, tables, menu items, and shifts.
 */
function createDevMemoryPool() {
  const adminHash = bcrypt.hashSync('Admin@123', 8);
  const chefHash = bcrypt.hashSync('Chef@123', 8);
  const waiterHash = bcrypt.hashSync('Waiter@123', 8);
  const customerHash = bcrypt.hashSync('Customer@123', 8);

  const todayStart = new Date();
  todayStart.setHours(10, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(22, 0, 0, 0);

  const state = {
    seq: {
      users: 6,
      refresh_tokens: 0,
      shifts: 4,
      dining_tables: 8,
      reservations: 0,
      menu_items: 11,
      orders: 0,
      order_items: 0,
      payments: 0,
    },
    users: [
      { id: 1, name: 'Aarav Mehta', email: 'admin@restaurant.local', password_hash: adminHash, role: 'ADMIN', is_active: true, created_at: new Date().toISOString() },
      { id: 2, name: 'Marco Rossi', email: 'chef1@restaurant.local', password_hash: chefHash, role: 'CHEF', is_active: true, created_at: new Date().toISOString() },
      { id: 3, name: 'Priya Nair', email: 'chef2@restaurant.local', password_hash: chefHash, role: 'CHEF', is_active: true, created_at: new Date().toISOString() },
      { id: 4, name: 'Liam Chen', email: 'waiter1@restaurant.local', password_hash: waiterHash, role: 'WAITER', is_active: true, created_at: new Date().toISOString() },
      { id: 5, name: 'Sofia Alvarez', email: 'waiter2@restaurant.local', password_hash: waiterHash, role: 'WAITER', is_active: true, created_at: new Date().toISOString() },
      { id: 6, name: 'Maya Kapoor', email: 'customer@restaurant.local', password_hash: customerHash, role: 'CUSTOMER', is_active: true, created_at: new Date().toISOString() },
    ],
    refresh_tokens: [],
    chef_profiles: [
      { user_id: 2, speciality: 'Wood-Fired Mains & Pasta' },
      { user_id: 3, speciality: 'Tandoor & Grills' },
    ],
    shifts: [
      { id: 1, user_id: 2, starts_at: todayStart.toISOString(), ends_at: todayEnd.toISOString() },
      { id: 2, user_id: 3, starts_at: todayStart.toISOString(), ends_at: todayEnd.toISOString() },
      { id: 3, user_id: 4, starts_at: todayStart.toISOString(), ends_at: todayEnd.toISOString() },
      { id: 4, user_id: 5, starts_at: todayStart.toISOString(), ends_at: todayEnd.toISOString() },
    ],
    dining_tables: [
      { id: 1, table_no: 1, capacity: 2, status: 'FREE', waiter_id: 4 },
      { id: 2, table_no: 2, capacity: 2, status: 'FREE', waiter_id: 4 },
      { id: 3, table_no: 3, capacity: 4, status: 'FREE', waiter_id: 4 },
      { id: 4, table_no: 4, capacity: 4, status: 'FREE', waiter_id: 4 },
      { id: 5, table_no: 5, capacity: 4, status: 'FREE', waiter_id: 5 },
      { id: 6, table_no: 6, capacity: 6, status: 'FREE', waiter_id: 5 },
      { id: 7, table_no: 7, capacity: 6, status: 'FREE', waiter_id: 5 },
      { id: 8, table_no: 8, capacity: 8, status: 'FREE', waiter_id: 5 },
    ],
    reservations: [],
    menu_items: [
      { id: 1, name: 'Truffle Arancini', category: 'Starters', price: 11.5, is_available: true, is_deleted: false },
      { id: 2, name: 'Crispy Calamari', category: 'Starters', price: 13.0, is_available: true, is_deleted: false },
      { id: 3, name: 'Burrata & Heirloom Tomato', category: 'Starters', price: 14.5, is_available: true, is_deleted: false },
      { id: 4, name: 'Wood-Fired Margherita', category: 'Mains', price: 16.0, is_available: true, is_deleted: false },
      { id: 5, name: 'Wild Mushroom Risotto', category: 'Mains', price: 21.0, is_available: true, is_deleted: false },
      { id: 6, name: 'Herb-Crusted Salmon', category: 'Mains', price: 26.5, is_available: true, is_deleted: false },
      { id: 7, name: 'Chargrilled Lamb Chops', category: 'Mains', price: 29.0, is_available: true, is_deleted: false },
      { id: 8, name: 'Tiramisu Classico', category: 'Desserts', price: 9.5, is_available: true, is_deleted: false },
      { id: 9, name: 'Dark Chocolate Fondant', category: 'Desserts', price: 10.5, is_available: true, is_deleted: false },
      { id: 10, name: 'Yuzu Basil Lemonade', category: 'Drinks', price: 6.0, is_available: true, is_deleted: false },
      { id: 11, name: 'Espresso Martini (Zero-Proof)', category: 'Drinks', price: 8.5, is_available: true, is_deleted: false },
    ],
    orders: [],
    order_items: [],
    payments: [],
  };

  async function query(rawSql, params = []) {
    const sql = rawSql.replace(/\s+/g, ' ').trim();

    if (sql === 'SELECT 1' || sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
      return { rows: [{ ok: 1 }] };
    }

    // --- AUTH & REFRESH TOKENS ---
    if (sql.startsWith('SELECT id FROM users WHERE email = $1')) {
      return { rows: state.users.filter((u) => u.email === params[0]).map((u) => ({ id: u.id })) };
    }
    if (sql.startsWith('INSERT INTO users')) {
      const id = ++state.seq.users;
      const role = sql.includes("'CUSTOMER'") ? 'CUSTOMER' : params[3];
      const user = {
        id,
        name: params[0],
        email: params[1],
        password_hash: params[2],
        role,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      state.users.push(user);
      return { rows: [{ ...user }] };
    }
    if (sql.startsWith('INSERT INTO chef_profiles')) {
      const existing = state.chef_profiles.find((c) => c.user_id === params[0]);
      if (existing) existing.speciality = params[1];
      else state.chef_profiles.push({ user_id: params[0], speciality: params[1] });
      return { rows: [] };
    }
    if (sql.startsWith('INSERT INTO refresh_tokens')) {
      const row = {
        id: ++state.seq.refresh_tokens,
        user_id: params[0],
        token_hash: params[1],
        expires_at: params[2],
        revoked_at: null,
      };
      state.refresh_tokens.push(row);
      return { rows: [row] };
    }
    if (sql.includes('FROM refresh_tokens rt JOIN users u')) {
      const rt = state.refresh_tokens.find((t) => t.token_hash === params[0]);
      if (!rt) return { rows: [] };
      const u = state.users.find((x) => x.id === rt.user_id);
      if (!u) return { rows: [] };
      const cp = state.chef_profiles.find((c) => c.user_id === u.id);
      return {
        rows: [{
          token_id: rt.id,
          user_id: rt.user_id,
          expires_at: rt.expires_at,
          revoked_at: rt.revoked_at,
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          is_active: u.is_active,
          speciality: cp ? cp.speciality : null,
        }],
      };
    }
    if (sql.startsWith('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1')) {
      const rt = state.refresh_tokens.find((t) => t.id === params[0]);
      if (rt) rt.revoked_at = new Date().toISOString();
      return { rows: [] };
    }
    if (sql.startsWith('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1')) {
      const rt = state.refresh_tokens.find((t) => t.token_hash === params[0] && !t.revoked_at);
      if (rt) rt.revoked_at = new Date().toISOString();
      return { rows: [] };
    }
    if (sql.startsWith('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1')) {
      for (const rt of state.refresh_tokens) {
        if (rt.user_id === params[0] && !rt.revoked_at) rt.revoked_at = new Date().toISOString();
      }
      return { rows: [] };
    }

    // --- USERS ---
    if (sql.includes('FROM users u') && sql.includes('WHERE u.email = $1')) {
      const u = state.users.find((x) => x.email === params[0]);
      if (!u) return { rows: [] };
      const cp = state.chef_profiles.find((c) => c.user_id === u.id);
      return { rows: [{ ...u, speciality: cp ? cp.speciality : null }] };
    }
    if (sql.includes('FROM users u') && sql.includes('WHERE u.id = $1')) {
      const u = state.users.find((x) => x.id === params[0]);
      if (!u) return { rows: [] };
      const cp = state.chef_profiles.find((c) => c.user_id === u.id);
      return { rows: [{ ...u, speciality: cp ? cp.speciality : null }] };
    }
    if (sql.includes('FROM users u') && sql.includes('ORDER BY u.id ASC')) {
      let rows = state.users;
      if (params.length === 1) rows = rows.filter((u) => u.role === params[0]);
      return {
        rows: rows.map((u) => ({
          ...u,
          speciality: state.chef_profiles.find((c) => c.user_id === u.id)?.speciality ?? null,
        })),
      };
    }
    if (sql.startsWith('SELECT id, role, is_active FROM users WHERE id = $1')) {
      const u = state.users.find((x) => x.id === params[0]);
      return { rows: u ? [{ id: u.id, role: u.role, is_active: u.is_active }] : [] };
    }
    if (sql.startsWith('SELECT id, name, role, is_active FROM users WHERE id = $1')) {
      const u = state.users.find((x) => x.id === params[0]);
      return { rows: u ? [{ id: u.id, name: u.name, role: u.role, is_active: u.is_active }] : [] };
    }
    if (sql.startsWith("SELECT id FROM users WHERE id = $1 AND role = 'WAITER'")) {
      const u = state.users.find((x) => x.id === params[0] && x.role === 'WAITER' && x.is_active);
      return { rows: u ? [{ id: u.id }] : [] };
    }
    if (sql.startsWith('UPDATE users SET')) {
      const id = params[params.length - 1];
      const u = state.users.find((x) => x.id === id);
      if (!u) return { rows: [] };
      for (const key of ['name', 'is_active', 'role']) {
        const m = sql.match(new RegExp(`${key} = \\$(\\d+)`));
        if (m) u[key] = params[Number(m[1]) - 1];
      }
      return { rows: [{ id: u.id, name: u.name, email: u.email, role: u.role, is_active: u.is_active }] };
    }

    // --- SHIFTS ---
    if (sql.startsWith('SELECT s.id, s.user_id')) {
      return {
        rows: [...state.shifts]
          .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
          .map((s) => {
            const u = state.users.find((x) => x.id === s.user_id);
            return { ...s, user_name: u?.name, user_role: u?.role };
          }),
      };
    }
    if (sql.startsWith('INSERT INTO shifts')) {
      const row = { id: ++state.seq.shifts, user_id: params[0], starts_at: params[1], ends_at: params[2] };
      state.shifts.push(row);
      return { rows: [row] };
    }

    // --- MENU ---
    if (sql.includes('FROM menu_items WHERE is_deleted = FALSE')) {
      let rows = state.menu_items.filter((m) => !m.is_deleted);
      if (params.length === 1) rows = rows.filter((m) => m.category === params[0]);
      return { rows: rows.map((m) => ({ ...m })) };
    }
    if (sql.startsWith('INSERT INTO menu_items')) {
      const item = {
        id: ++state.seq.menu_items,
        name: params[0],
        category: params[1],
        price: Number(params[2]),
        is_available: params[3],
        is_deleted: false,
      };
      state.menu_items.push(item);
      return { rows: [{ ...item }] };
    }
    if (sql.startsWith('UPDATE menu_items SET is_available = $1 WHERE id = $2')) {
      const item = state.menu_items.find((m) => m.id === params[1] && !m.is_deleted);
      if (!item) return { rows: [] };
      item.is_available = params[0];
      return { rows: [{ ...item }] };
    }
    if (sql.startsWith('UPDATE menu_items SET is_deleted = TRUE')) {
      const item = state.menu_items.find((m) => m.id === params[0] && !m.is_deleted);
      if (!item) return { rows: [] };
      item.is_deleted = true;
      item.is_available = false;
      return { rows: [{ id: item.id }] };
    }
    if (sql.startsWith('UPDATE menu_items SET')) {
      const id = params[params.length - 1];
      const item = state.menu_items.find((m) => m.id === id && !m.is_deleted);
      if (!item) return { rows: [] };
      for (const key of ['name', 'category', 'price', 'is_available']) {
        const m = sql.match(new RegExp(`${key} = \\$(\\d+)`));
        if (m) item[key] = key === 'price' ? Number(params[Number(m[1]) - 1]) : params[Number(m[1]) - 1];
      }
      return { rows: [{ ...item }] };
    }
    if (sql.includes('FROM menu_items WHERE id = ANY($1::int[])')) {
      const ids = params[0];
      return { rows: state.menu_items.filter((m) => ids.includes(m.id)).map((m) => ({ ...m })) };
    }

    // --- TABLES ---
    if (sql.includes('FROM dining_tables dt LEFT JOIN users u')) {
      return {
        rows: [...state.dining_tables]
          .sort((a, b) => a.table_no - b.table_no)
          .map((t) => ({
            ...t,
            waiter_name: state.users.find((u) => u.id === t.waiter_id)?.name ?? null,
          })),
      };
    }
    if (sql.startsWith('SELECT id, table_no, capacity, status FROM dining_tables')) {
      return { rows: [...state.dining_tables].sort((a, b) => a.table_no - b.table_no).map((t) => ({ ...t })) };
    }
    if (sql.startsWith('SELECT id, table_no, capacity, status, waiter_id FROM dining_tables WHERE id = $1') ||
        sql.startsWith('SELECT id, table_no, status, waiter_id FROM dining_tables WHERE id = $1') ||
        sql.startsWith('SELECT id, table_no, capacity FROM dining_tables WHERE id = $1')) {
      const t = state.dining_tables.find((x) => x.id === params[0]);
      return { rows: t ? [{ ...t }] : [] };
    }
    if (sql.startsWith('SELECT id, table_no, status, waiter_id FROM dining_tables WHERE table_no = $1')) {
      const t = state.dining_tables.find((x) => x.table_no === params[0]);
      return { rows: t ? [{ ...t }] : [] };
    }
    if (sql.startsWith('INSERT INTO dining_tables')) {
      if (state.dining_tables.some((t) => t.table_no === params[0])) {
        const err = new Error('duplicate');
        err.code = '23505';
        throw err;
      }
      const table = {
        id: ++state.seq.dining_tables,
        table_no: params[0],
        capacity: params[1],
        status: 'FREE',
        waiter_id: params[2],
      };
      state.dining_tables.push(table);
      return { rows: [{ ...table }] };
    }
    if (sql.startsWith('UPDATE dining_tables SET status = $1 WHERE id = $2')) {
      const t = state.dining_tables.find((x) => x.id === params[1]);
      if (!t) return { rows: [] };
      t.status = params[0];
      return { rows: [{ ...t }] };
    }
    if (sql.startsWith("UPDATE dining_tables SET status = 'OCCUPIED' WHERE id = $1")) {
      const t = state.dining_tables.find((x) => x.id === params[0]);
      if (!t) return { rows: [] };
      t.status = 'OCCUPIED';
      return { rows: [{ ...t }] };
    }
    if (sql.startsWith('UPDATE dining_tables SET')) {
      const id = params[params.length - 1];
      const t = state.dining_tables.find((x) => x.id === id);
      if (!t) return { rows: [] };
      for (const key of ['capacity', 'waiter_id']) {
        const m = sql.match(new RegExp(`${key} = \\$(\\d+)`));
        if (m) t[key] = params[Number(m[1]) - 1];
      }
      return { rows: [{ ...t }] };
    }

    // --- RESERVATIONS ---
    if (sql.includes('FROM reservations r JOIN dining_tables dt')) {
      let rows = state.reservations.map((r) => {
        const dt = state.dining_tables.find((t) => t.id === r.table_id);
        const u = state.users.find((x) => x.id === r.customer_id);
        return {
          ...r,
          table_no: dt?.table_no,
          capacity: dt?.capacity,
          customer_name: u?.name,
        };
      });
      if (params.length === 1) rows = rows.filter((r) => r.customer_id === params[0]);
      return { rows };
    }
    if (sql.includes("FROM reservations WHERE table_id = $1 AND status = 'BOOKED'")) {
      const [tableId, startIso, endIso] = params;
      const startMs = new Date(startIso).getTime();
      const endMs = new Date(endIso).getTime();
      const hits = state.reservations.filter(
        (r) =>
          r.table_id === tableId &&
          r.status === 'BOOKED' &&
          new Date(r.starts_at).getTime() < endMs &&
          new Date(r.ends_at).getTime() > startMs
      );
      return { rows: hits.map((r) => ({ id: r.id })) };
    }
    if (sql.startsWith('INSERT INTO reservations')) {
      const row = {
        id: ++state.seq.reservations,
        table_id: params[0],
        customer_id: params[1],
        starts_at: params[2],
        ends_at: params[3],
        status: 'BOOKED',
      };
      state.reservations.push(row);
      return { rows: [{ ...row }] };
    }
    if (sql.startsWith('SELECT id, customer_id, status FROM reservations WHERE id = $1')) {
      const r = state.reservations.find((x) => x.id === params[0]);
      return { rows: r ? [{ ...r }] : [] };
    }
    if (sql.startsWith("UPDATE reservations SET status = 'CANCELLED' WHERE id = $1")) {
      const r = state.reservations.find((x) => x.id === params[0] && x.status === 'BOOKED');
      if (!r) return { rows: [] };
      r.status = 'CANCELLED';
      return { rows: [{ ...r }] };
    }

    // --- ORDERS ---
    if (sql.startsWith('SELECT id FROM orders WHERE customer_id = $1')) {
      return {
        rows: state.orders
          .filter((o) => o.customer_id === params[0] && !['PAID', 'CANCELLED'].includes(o.status))
          .map((o) => ({ id: o.id })),
      };
    }
    if (sql.startsWith('INSERT INTO orders')) {
      const order = {
        id: ++state.seq.orders,
        table_id: params[0],
        customer_id: params[1],
        waiter_id: params[2],
        status: 'PLACED',
        created_at: new Date().toISOString(),
      };
      state.orders.push(order);
      return { rows: [{ ...order }] };
    }
    if (sql.startsWith('INSERT INTO order_items')) {
      const item = {
        id: ++state.seq.order_items,
        order_id: params[0],
        menu_item_id: params[1],
        chef_id: null,
        quantity: params[2],
        unit_price: Number(params[3]),
      };
      state.order_items.push(item);
      return { rows: [{ ...item }] };
    }
    if (sql.includes('FROM orders o JOIN dining_tables dt') && sql.includes('WHERE o.id = $1')) {
      const o = state.orders.find((x) => x.id === params[0]);
      if (!o) return { rows: [] };
      const t = state.dining_tables.find((x) => x.id === o.table_id);
      const cu = state.users.find((x) => x.id === o.customer_id);
      const effectiveWaiterId = o.waiter_id ?? t?.waiter_id ?? null;
      const wu = state.users.find((x) => x.id === effectiveWaiterId);
      return {
        rows: [{
          ...o,
          waiter_id: effectiveWaiterId,
          effective_waiter_id: effectiveWaiterId,
          table_no: t?.table_no,
          customer_name: cu?.name ?? null,
          waiter_name: wu?.name ?? null,
        }],
      };
    }
    if (sql.includes('FROM orders o JOIN dining_tables dt')) {
      let rows = [...state.orders]
        .sort((a, b) => b.id - a.id)
        .map((o) => {
          const t = state.dining_tables.find((x) => x.id === o.table_id);
          const cu = state.users.find((x) => x.id === o.customer_id);
          const effectiveWaiterId = o.waiter_id ?? t?.waiter_id ?? null;
          const wu = state.users.find((x) => x.id === effectiveWaiterId);
          return {
            ...o,
            waiter_id: effectiveWaiterId,
            table_no: t?.table_no,
            customer_name: cu?.name ?? null,
            waiter_name: wu?.name ?? null,
          };
        });
      if (sql.includes('WHERE o.customer_id = $1')) {
        rows = rows.filter((o) => o.customer_id === params[0]);
      } else if (sql.includes('WHERE o.waiter_id = $1')) {
        rows = rows.filter((o) => o.waiter_id === params[0]);
      }
      return { rows };
    }
    if (sql.includes('FROM order_items oi JOIN menu_items mi') && sql.includes('ANY($1::int[])')) {
      const orderIds = params[0];
      return {
        rows: state.order_items
          .filter((oi) => orderIds.includes(oi.order_id))
          .map((oi) => {
            const mi = state.menu_items.find((m) => m.id === oi.menu_item_id);
            return { ...oi, item_name: mi?.name, item_category: mi?.category };
          }),
      };
    }
    if (sql.includes('FROM order_items oi JOIN menu_items mi') && sql.includes('WHERE oi.order_id = $1')) {
      return {
        rows: state.order_items
          .filter((oi) => oi.order_id === params[0])
          .map((oi) => {
            const mi = state.menu_items.find((m) => m.id === oi.menu_item_id);
            return { ...oi, item_name: mi?.name };
          }),
      };
    }
    if (sql.startsWith('UPDATE orders SET status = $1 WHERE id = $2 AND status = $3')) {
      const o = state.orders.find((x) => x.id === params[1] && x.status === params[2]);
      if (!o) return { rows: [] };
      o.status = params[0];
      return { rows: [{ ...o }] };
    }
    if (sql.startsWith('UPDATE order_items SET chef_id = $1 WHERE order_id = $2')) {
      for (const oi of state.order_items) {
        if (oi.order_id === params[1] && oi.chef_id === null) oi.chef_id = params[0];
      }
      return { rows: [] };
    }

    // --- BILLING & PAYMENTS ---
    if (sql === 'SELECT id FROM orders WHERE id = $1 FOR UPDATE') {
      const o = state.orders.find((x) => x.id === params[0]);
      return { rows: o ? [{ id: o.id }] : [] };
    }
    if (sql.includes('FROM payments WHERE order_id = $1')) {
      return { rows: state.payments.filter((p) => p.order_id === params[0]).map((p) => ({ ...p })) };
    }
    if (sql.startsWith('INSERT INTO payments')) {
      const p = {
        id: ++state.seq.payments,
        order_id: params[0],
        amount: Number(params[1]),
        method: params[2],
        paid_at: new Date().toISOString(),
      };
      state.payments.push(p);
      return { rows: [{ ...p }] };
    }
    if (sql.startsWith("UPDATE orders SET status = 'PAID' WHERE id = $1 AND status = 'SERVED'")) {
      const o = state.orders.find((x) => x.id === params[0] && x.status === 'SERVED');
      if (!o) return { rows: [] };
      o.status = 'PAID';
      return { rows: [{ status: 'PAID' }] };
    }

    // --- REPORTS ---
    if (sql.includes('FROM payments p GROUP BY DATE')) {
      const byDay = new Map();
      for (const p of state.payments) {
        const day = p.paid_at.slice(0, 10);
        if (!byDay.has(day)) byDay.set(day, { day, orders: new Set(), revenue: 0 });
        const entry = byDay.get(day);
        entry.orders.add(p.order_id);
        entry.revenue += p.amount;
      }
      return {
        rows: Array.from(byDay.values()).map((e) => ({
          day: e.day,
          orders_paid: e.orders.size,
          revenue: Math.round(e.revenue * 100) / 100,
        })),
      };
    }
    if (sql.includes('FROM payments GROUP BY method')) {
      const byMethod = new Map();
      for (const p of state.payments) {
        if (!byMethod.has(p.method)) byMethod.set(p.method, { method: p.method, count: 0, total: 0 });
        const entry = byMethod.get(p.method);
        entry.count += 1;
        entry.total += p.amount;
      }
      return { rows: Array.from(byMethod.values()) };
    }
    if (sql.includes('FROM order_items oi JOIN orders o')) {
      const byItem = new Map();
      for (const oi of state.order_items) {
        const o = state.orders.find((x) => x.id === oi.order_id);
        if (!o || o.status === 'CANCELLED') continue;
        const mi = state.menu_items.find((m) => m.id === oi.menu_item_id);
        if (!mi) continue;
        if (!byItem.has(mi.id)) {
          byItem.set(mi.id, { id: mi.id, name: mi.name, category: mi.category, units_sold: 0, gross_sales: 0 });
        }
        const entry = byItem.get(mi.id);
        entry.units_sold += oi.quantity;
        entry.gross_sales += oi.quantity * oi.unit_price;
      }
      return {
        rows: Array.from(byItem.values()).sort((a, b) => b.units_sold - a.units_sold),
      };
    }
    if (sql.includes('AS today_revenue')) {
      const totalRev = state.payments.reduce((s, p) => s + p.amount, 0);
      return {
        rows: [{
          today_revenue: Math.round(totalRev * 100) / 100,
          total_revenue: Math.round(totalRev * 100) / 100,
          total_orders: state.orders.filter((o) => o.status !== 'CANCELLED').length,
          paid_orders: state.orders.filter((o) => o.status === 'PAID').length,
        }],
      };
    }

    return { rows: [] };
  }

  return {
    query,
    connect: async () => ({ query, release: () => {} }),
  };
}

module.exports = { createDevMemoryPool };

