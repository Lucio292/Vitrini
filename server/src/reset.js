import './env.js';
import fs from 'node:fs';
import { dbFile } from './storage.js';

for (const file of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) {
  fs.rmSync(file, { force: true });
}

const { seed } = await import('./seed.js');
seed();
console.log('Banco recriado com os dados de demonstração.');
