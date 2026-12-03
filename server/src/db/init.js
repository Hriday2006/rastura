const fs = require('fs');
const path = require('path');
const db = require('./pool');

async function initDb() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await db.query(sql);
  console.log('Database schema initialized.');
}

if (require.main === module) {
  initDb()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to initialize schema:', err);
      process.exit(1);
    });
}

module.exports = { initDb };

