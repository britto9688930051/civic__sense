const app = require('./src/app');
const env = require('./src/config/env');
const { testConnection } = require('./src/config/db');

async function startServer() {
  try {
    await testConnection();
    console.log(`[CivicSense] Connected to MySQL database "${env.db.database}" on ${env.db.host}:${env.db.port}`);
  } catch (err) {
    console.error('[CivicSense] MySQL connection warning:', err.message);
    console.error('[CivicSense] Ensure MySQL is running and .env credentials match your database.sql setup.');
  }

  app.listen(env.port, () => {
    console.log(`[CivicSense] Server running at http://localhost:${env.port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
