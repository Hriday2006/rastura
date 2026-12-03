const http = require('http');
const env = require('./config/env');
const db = require('./db/pool');
const { initDb } = require('./db/init');
const { seed } = require('./db/seed');
const { createDevMemoryPool } = require('./db/devMemoryDb');
const app = require('./app');
const { initSockets } = require('./sockets');

async function start() {
  if (process.env.USE_IN_MEMORY_DB === 'true') {
    db.setPool(createDevMemoryPool());
    console.log('Running with in-memory demo database (USE_IN_MEMORY_DB=true).');
  } else {
    try {
      await db.query('SELECT 1');
      await initDb();
      const userCount = await db.query('SELECT COUNT(*)::int AS count FROM users');
      if (userCount.rows[0].count === 0) {
        await seed();
      }
      console.log('Connected to PostgreSQL and verified schema.');
    } catch (err) {
      if (env.NODE_ENV !== 'production') {
        console.warn(
          `PostgreSQL unavailable (${err.code || err.message}); starting in-memory demo store with seeded accounts.`
        );
        db.setPool(createDevMemoryPool());
      } else {
        throw err;
      }
    }
  }

  const server = http.createServer(app);
  initSockets(server);

  server.listen(env.PORT, () => {
    console.log(`Restaurant API & Socket.IO listening on http://localhost:${env.PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
