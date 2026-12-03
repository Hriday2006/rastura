const { Pool } = require('pg');
const env = require('../config/env');

let activePool = null;

function getPool() {
  if (!activePool) {
    activePool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
    });
  }
  return activePool;
}

/**
 * Allows tests to swap in a mock or in-memory query runner cleanly.
 */
function setPool(customPool) {
  activePool = customPool;
}

module.exports = {
  query: (text, params) => getPool().query(text, params),
  connect: () => getPool().connect(),
  getPool,
  setPool,
};

