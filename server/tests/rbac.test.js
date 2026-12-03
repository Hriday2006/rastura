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
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.body.accessToken;
}

describe('RBAC and ownership enforcement', () => {
  let mock;

  beforeEach(() => {
    mock = createMockDb();
    db.setPool(mock);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/orders');
    assert.equal(res.status, 401);
  });

  it('forces CUSTOMER role on self-registration even if role is sent in body', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'New Guest',
        email: 'guest@test.local',
        password: 'Password123!',
        role: 'ADMIN',
      });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'CUSTOMER');
  });

  it('returns 403 when non-admins access admin routes', async () => {
    const chefToken = await loginAs('chef@test.local');
    const waiterToken = await loginAs('waiter1@test.local');
    const custToken = await loginAs('cust1@test.local');

    for (const token of [chefToken, waiterToken, custToken]) {
      const staffRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Rogue',
          email: 'rogue@test.local',
          password: 'Password123!',
          role: 'WAITER',
        });
      assert.equal(staffRes.status, 403);

      const reportRes = await request(app)
        .get('/api/reports/sales')
        .set('Authorization', `Bearer ${token}`);
      assert.equal(reportRes.status, 403);

      const menuCreate = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Steak', category: 'Mains', price: 30 });
      assert.equal(menuCreate.status, 403);
    }
  });

  it('allows ADMIN and CHEF to toggle availability, but blocks WAITER and CUSTOMER', async () => {
    const chefToken = await loginAs('chef@test.local');
    const waiterToken = await loginAs('waiter1@test.local');
    const custToken = await loginAs('cust1@test.local');

    const chefRes = await request(app)
      .patch('/api/menu/1/availability')
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ is_available: false });
    assert.equal(chefRes.status, 200);
    assert.equal(chefRes.body.item.is_available, false);

    const waiterRes = await request(app)
      .patch('/api/menu/1/availability')
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({ is_available: true });
    assert.equal(waiterRes.status, 403);

    const custRes = await request(app)
      .patch('/api/menu/1/availability')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ is_available: true });
    assert.equal(custRes.status, 403);
  });

  it('enforces table assignment ownership for waiters', async () => {
    const waiter1Token = await loginAs('waiter1@test.local'); // assigned to table 1
    const waiter2Token = await loginAs('waiter2@test.local'); // assigned to table 2
    const custToken = await loginAs('cust1@test.local');

    // Customer cannot view floor tables
    const custTables = await request(app)
      .get('/api/tables')
      .set('Authorization', `Bearer ${custToken}`);
    assert.equal(custTables.status, 403);

    // Waiter 1 can update table 1, blocked on table 2
    const okRes = await request(app)
      .patch('/api/tables/1/status')
      .set('Authorization', `Bearer ${waiter1Token}`)
      .send({ status: 'CLEANING' });
    assert.equal(okRes.status, 200);

    const deniedRes = await request(app)
      .patch('/api/tables/2/status')
      .set('Authorization', `Bearer ${waiter1Token}`)
      .send({ status: 'CLEANING' });
    assert.equal(deniedRes.status, 403);

    // Waiter 2 can update table 2
    const ok2 = await request(app)
      .patch('/api/tables/2/status')
      .set('Authorization', `Bearer ${waiter2Token}`)
      .send({ status: 'RESERVED' });
    assert.equal(ok2.status, 200);
  });

  it('prevents customers from reading each other’s orders or bills', async () => {
    const cust1Token = await loginAs('cust1@test.local');
    const cust2Token = await loginAs('cust2@test.local');

    const placed = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ table_id: 1, items: [{ menu_item_id: 1, quantity: 1 }] });
    assert.equal(placed.status, 201);
    const orderId = placed.body.order.id;

    // Customer 2 cannot read Customer 1's order or bill
    const readOther = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${cust2Token}`);
    assert.equal(readOther.status, 403);

    const billOther = await request(app)
      .get(`/api/orders/${orderId}/bill`)
      .set('Authorization', `Bearer ${cust2Token}`);
    assert.equal(billOther.status, 403);

    const listOther = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${cust2Token}`);
    assert.equal(listOther.status, 200);
    assert.equal(listOther.body.orders.length, 0);
  });
});

