import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const serverRoot = path.join(__dirname, '..');

// Em produção (Docker/hospedagem) aponte DATA_DIR para um volume persistente.
export const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(serverRoot, 'data');
export const uploadsDir = path.join(dataDir, 'uploads');
export const dbFile = path.join(dataDir, 'vitrine.db');

// Fotos de demonstração que acompanham o código (servidas como /uploads/seed/...).
const bundledSeedDir = path.join(serverRoot, 'data', 'uploads', 'seed');

fs.mkdirSync(uploadsDir, { recursive: true });

function copyMissing(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) copyMissing(from, to);
    else if (!fs.existsSync(to)) fs.copyFileSync(from, to);
  }
}

// Quando DATA_DIR é um volume novo, copia as fotos do seed para dentro dele.
export function ensureSeedAssets() {
  const target = path.join(uploadsDir, 'seed');
  if (!fs.existsSync(bundledSeedDir)) return;
  if (path.resolve(bundledSeedDir) === path.resolve(target)) return;
  copyMissing(bundledSeedDir, target);
}
