import './env.js';
import { app } from './app.js';
import { seed } from './seed.js';
import { db } from './db.js';
import { dataDir } from './storage.js';

seed();

const port = Number(process.env.PORT) || 3001;
const env = process.env.NODE_ENV || 'development';
const server = app.listen(port, () => {
  console.log(`Vitrine API rodando em http://localhost:${port} (${env}) · dados em ${dataDir}`);
});

function shutdown(signal) {
  console.log(`\n${signal} recebido. Encerrando servidor...`);
  server.close(() => {
    try {
      db.pragma('wal_checkpoint(TRUNCATE)');
      db.close();
    } catch {
      // banco já fechado
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 8000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
