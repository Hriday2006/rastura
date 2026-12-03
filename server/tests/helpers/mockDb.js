const bcrypt = require('bcryptjs');

/**
 * Lightweight in-memory SQL pool adapter for testing Express routes & services
 * end-to-end without requiring an external PostgreSQL daemon.
 */
function createMockDb() {
  const passwordHash = bcrypt.hashSync('Password123!', 4);

  const state = {
    seq: {
      users: 10,
      refresh_tokens: 1,
      shifts: 1,
      dining_tables: 10,
      reservations: 1,
      menu_items: 10,
      orders: 1,
      order_items: 1,
      payments: 1,
    },
    users: [
      { id: 1, name: 'Admin', email: 'admin@test.local', password_hash: passwordHash, role: 'ADMIN', is_active: true, created_at: new Date().toISOString() },
      { id: 2, name: 'Chef', email: 'chef@test.local', password_hash: passwordHash, role: 'CHEF', is_active: true, created_at: new Date().toISOString() },
      { id: 3, name: 'Waiter 1', email: 'waiter1@test.local', password_hash: passwordHash, role: 'WAITER', is_active: true, created_at: new Date().toISOString() },
      { id: 4, name: 'Waiter 2', email: 'waiter2@test.local', password_hash: passwordHash, role: 'WAITER', is_active: true, created_at: new Date().toISOString() },
      { id: 5, name: 'Customer 1', email: 'cust1@test.local', password_hash: passwordHash, role: 'CUSTOMER', is_active: true, created_at: new Date().toISOString() },
      { id: 6, name: 'Customer 2', email: 'cust2@test.local', password_hash: passwordHash, role: 'CUSTOMER', is_active: true, created_at: new Date().toISOString() },
    ],
    refresh_tokens: [],
    chef_profiles: [{ user_id: 2, speciality: 'Pasta' }],
    shifts: [],
    dining_tables: [
      { id: 1, table_no: 1, capacity: 4, status: 'FREE', waiter_id: 3 },
      { id: 2, table_no: 2, capacity: 2, status: 'FREE', waiter_id: 4 },
    ],
    reservations: [],
    menu_items: [
      { id: 1, name: 'Margherita Pizza', category: 'Mains', price: 20.0, is_available: true, is_deleted: false },
      { id: 2, name: 'Sold Out Pasta', category: 'Mains', price: 15.0, is_available: false, is_deleted: false },
      { id: 3, name: 'Lemonade', category: 'Drinks', price: 5.0, is_available: true, is_deleted: false },
    ],
    orders: [],
    order_items: [],
    payments: [],
  };

  async function query(rawSql, params = []) {
    const sql = rawSql.replace(/\s+/g, ' ').trim();

    if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
      return { rows: [] };
    }

    // --- AUTH & USERS ---
    if (sql.startsWith('SELECT id FROM users WHERE email = $1')) {
      const rows = state.users.filter((u) => u.email === params[0]).map((u) => ({ id: u.id }));
      return { rows };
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
      if (sql.includes('is_active = $')) {
        const match = sql.match(/is_active = \$(\d+)/);
        if (match) u.is_active = params[Number(match[1]) - 1];
      }
      return { rows: [{ id: u.id, name: u.name, email: u.email, role: u.role, is_active: u.is_active }] };
    }
    if (sql.startsWith('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1')) {
      for (const rt of state.refresh_tokens) {
        if (rt.user_id === params[0] && !rt.revoked_at) rt.revoked_at = new Date().toISOString();
      }
      return { rows: [] };
    }

    // --- SHIFTS ---
    if (sql.startsWith('SELECT s.id, s.user_id')) {
      return {
        rows: state.shifts.map((s) => {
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
    if (sql.includes('FROM menu_items WHERE id = ANY($1::int[])')) {
      const ids = params[0];
      return { rows: state.menu_items.filter((m) => ids.includes(m.id)).map((m) => ({ ...m })) };
    }

    // --- TABLES ---
    if (sql.includes('FROM dining_tables dt LEFT JOIN users u')) {
      return {
        rows: state.dining_tables.map((t) => ({
          ...t,
          waiter_name: state.users.find((u) => u.id === t.waiter_id)?.name ?? null,
        })),
      };
    }
    if (sql.startsWith('SELECT id, table_no, capacity, status FROM dining_tables')) {
      return { rows: state.dining_tables.map((t) => ({ ...t })) };
    }
    if (sql.startsWith('SELECT id, table_no, capacity, status, waiter_id FROM dining_tables WHERE id = $1')) {
      const t = state.dining_tables.find((x) => x.id === params[0]);
      return { rows: t ? [{ ...t }] : [] };
    }
    if (sql.startsWith('SELECT id, table_no, status, waiter_id FROM dining_tables WHERE id = $1')) {
      const t = state.dining_tables.find((x) => x.id === params[0]);
      return { rows: t ? [{ ...t }] : [] };
    }
    if (sql.startsWith('SELECT id, table_no, capacity FROM dining_tables WHERE id = $1')) {
      const t = state.dining_tables.find((x) => x.id === params[0]);
      return { rows: t ? [{ ...t }] : [] };
    }
    if (sql.startsWith('INSERT INTO dining_tables')) {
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

    // --- RESERVATIONS ---
    if (sql.includes('FROM reservations WHERE table_id = $1 AND status = \'BOOKED\'')) {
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
      let rows = state.orders.map((o) => {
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
      return { rows: [] };
    }
    if (sql.includes('FROM payments GROUP BY method')) {
      return { rows: [] };
    }
    if (sql.includes('FROM order_items oi JOIN orders o')) {
      return { rows: [] };
    }
    if (sql.includes('AS today_revenue')) {
      const totalRev = state.payments.reduce((s, p) => s + p.amount, 0);
      return {
        rows: [{
          today_revenue: totalRev,
          total_revenue: totalRev,
          total_orders: state.orders.filter((o) => o.status !== 'CANCELLED').length,
          paid_orders: state.orders.filter((o) => o.status === 'PAID').length,
        }],
      };
    }

    throw new Error(`MockDb unhandled SQL: ${sql}`);
  }

  return {
    state,
    query,
    connect: async () => ({
      query,
      release: () => {},
    }),
  };
}

module.exports = { createMockDb };
