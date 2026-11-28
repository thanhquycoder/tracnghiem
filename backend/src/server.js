const app = require('./app');
const config = require('./config/env');
const { pingDb } = require('./config/db');

async function start() {
  try {
    await pingDb();
    console.log(`[DB] Connected to MySQL ${config.db.host}:${config.db.port}/${config.db.database}`);
  } catch (err) {
    console.warn(`[DB] Warning: Could not connect to MySQL on startup (${err.message}).`);
  }

  app.listen(config.port, () => {
    console.log(
      `[SERVER] OOP Trắc Nghiệm 2025 API listening on http://127.0.0.1:${config.port} (${config.nodeEnv})`
    );
  });
}

start();
