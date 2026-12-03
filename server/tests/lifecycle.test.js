const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.NODE_ENV = 'test';

const db = require('../src/db/pool');
const app = require('../src/app');
const { createMockDb } = require('./helpers/mockDb');

async function loginAs(email) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: 'Password123!' });
  assert.equal(res.status, 200);
  return res.body.accessToken;
}

describe('Order lifecycle, split billing, and reservation overlap', () => {
  let mock;

  beforeEach(() => {
    mock = createMockDb();
    db.setPool(mock);
  });

  it('computes order prices on the server and rejects unavailable items', async () => {
    const custToken = await loginAs('cust1@test.local');

    // Unavailable item rejected
    const bad = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ table_id: 1, items: [{ menu_item_id: 2, quantity: 1 }] });
    assert.equal(bad.status, 400);

    // Server uses DB unit_price (20.00), ignoring any client price field
    const ok = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        table_id: 1,
        items: [{ menu_item_id: 1, quantity: 2, unit_price: 0.01 }],
      });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.order.items[0].unit_price, 20);
  });

  it('enforces valid order state transitions and completes PAID on full split payments', async () => {
    const custToken = await loginAs('cust1@test.local');
    const chefToken = await loginAs('chef@test.local');
    const waiter1Token = await loginAs('waiter1@test.local'); // assigned to table 1
    const waiter2Token = await loginAs('waiter2@test.local'); // not assigned to table 1

    const placed = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ table_id: 1, items: [{ menu_item_id: 1, quantity: 1 }] }); // $20 + 5% tax = $21.00
    assert.equal(placed.status, 201);
    const orderId = placed.body.order.id;

    // Cannot jump directly from PLACED -> READY or PLACED -> SERVED
    const jump = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ status: 'READY' });
    assert.equal(jump.status, 400);

    // Chef moves PLACED -> ACCEPTED -> COOKING -> READY
    for (const nextStatus of ['ACCEPTED', 'COOKING', 'READY']) {
      const step = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${chefToken}`)
        .send({ status: nextStatus });
      assert.equal(step.status, 200);
      assert.equal(step.body.order.status, nextStatus);
    }

    // Customer cannot cancel once COOKING/READY
    const lateCancel = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ status: 'CANCELLED' });
    assert.equal(lateCancel.status, 400);

    // Unassigned waiter cannot mark SERVED
    const wrongWaiter = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${waiter2Token}`)
      .send({ status: 'SERVED' });
    assert.equal(wrongWaiter.status, 403);

    // Assigned waiter marks SERVED
    const served = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${waiter1Token}`)
      .send({ status: 'SERVED' });
    assert.equal(served.status, 200);
    assert.equal(served.body.order.status, 'SERVED');

    // Direct transition SERVED -> PAID via /status is rejected (system-only)
    const directPaid = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${waiter1Token}`)
      .send({ status: 'PAID' });
    assert.equal(directPaid.status, 400);

    // Check bill: subtotal 20, tax 1, total 21
    const billRes = await request(app)
      .get(`/api/orders/${orderId}/bill`)
      .set('Authorization', `Bearer ${custToken}`);
    assert.equal(billRes.status, 200);
    assert.equal(billRes.body.bill.total, 21);

    // Split payment 1: $10 CASH -> stays SERVED
    const pay1 = await request(app)
      .post(`/api/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${waiter1Token}`)
      .send({ amount: 10, method: 'CASH' });
    assert.equal(pay1.status, 201);
    assert.equal(pay1.body.bill.status, 'SERVED');
    assert.equal(pay1.body.bill.balanceDue, 11);

    // Split payment 2: $11 UPI -> transitions SERVED -> PAID
    const pay2 = await request(app)
      .post(`/api/orders/${orderId}/payments`)
      .set('Authorization', `Bearer ${waiter1Token}`)
      .send({ amount: 11, method: 'UPI' });
    assert.equal(pay2.status, 201);
    assert.equal(pay2.body.bill.status, 'PAID');
    assert.equal(pay2.body.bill.balanceDue, 0);
  });

  it('rejects overlapping table reservations and allows non-overlapping slots', async () => {
    const cust1Token = await loginAs('cust1@test.local');
    const cust2Token = await loginAs('cust2@test.local');

    const first = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({
        table_id: 1,
        starts_at: '2026-12-10T18:00:00.000Z',
        ends_at: '2026-12-10T20:00:00.000Z',
      });
    assert.equal(first.status, 201);

    // Overlapping slot on same table rejected with 409
    const overlap = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${cust2Token}`)
      .send({
        table_id: 1,
        starts_at: '2026-12-10T19:00:00.000Z',
        ends_at: '2026-12-10T21:00:00.000Z',
      });
    assert.equal(overlap.status, 409);

    // Non-overlapping slot succeeds
    const adjacent = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${cust2Token}`)
      .send({
        table_id: 1,
        starts_at: '2026-12-10T20:00:00.000Z',
        ends_at: '2026-12-10T22:00:00.000Z',
      });
    assert.equal(adjacent.status, 201);
  });
});

