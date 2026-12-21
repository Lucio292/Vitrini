// Gera um pacote .zip do Vitrine para distribuição/backup ou deploy manual.
// Uso: npm run package
// Resultado: release/vitrine-<versão>.zip
//
// Inclui o código-fonte, o build do frontend (web/dist), as fotos do seed e os
// arquivos de deploy. Não inclui node_modules, banco local, uploads de usuários
// nem o arquivo .env (segredos).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const releaseDir = path.join(root, 'release');
const zipName = `vitrine-${pkg.version}.zip`;
const zipPath = path.join(releaseDir, zipName);

if (!fs.existsSync(path.join(root, 'web', 'dist', 'index.html'))) {
  console.error('Build do frontend não encontrado. Rode "npm run build" antes de empacotar.');
  process.exit(1);
}

const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'vitrine-package-'));

const excludedDirs = new Set(['node_modules', '.git', 'release']);
const excludedFiles = new Set(['.env', 'vitrine.db', 'vitrine.db-wal', 'vitrine.db-shm']);
const uploadsDir = path.join(root, 'server', 'data', 'uploads');

// No Windows, fs.cpSync entrega caminhos com o prefixo "\\?\" — removemos antes de comparar.
function toRelative(source) {
  const clean = source.replace(/^\\\\\?\\/, '');
  return path.relative(root, clean).split(path.sep).join('/');
}

function shouldSkip(source) {
  const relative = toRelative(source);
  if (!relative) return false;
  const parts = relative.split('/');
  if (parts.some((part) => excludedDirs.has(part))) return true;
  if (excludedFiles.has(parts[parts.length - 1])) return true;
  if (relative.startsWith('.env.') && relative !== '.env.example') return true;
  // Dentro de uploads, apenas o material do seed é distribuído.
  if (relative.startsWith('server/data/uploads/') && !relative.startsWith('server/data/uploads/seed')) return true;
  return false;
}

try {
  fs.cpSync(root, staging, {
    recursive: true,
    filter: (source) => !shouldSkip(source),
  });

  fs.mkdirSync(releaseDir, { recursive: true });
  fs.rmSync(zipPath, { force: true });

  let archived = false;
  try {
    // Windows 10+ (bsdtar) e macOS suportam -a para criar .zip pelo nome.
    execFileSync('tar', ['-a', '-cf', zipPath, '-C', staging, '.'], { stdio: 'pipe' });
    archived = true;
  } catch {
    archived = false;
  }
  if (!archived) {
    try {
      execFileSync('zip', ['-rq', zipPath, '.'], { cwd: staging, stdio: 'pipe' });
      archived = true;
    } catch {
      archived = false;
    }
  }
  if (!archived) {
    console.error('Não foi possível criar o .zip (instale "zip" ou use Windows 10+/macOS).');
    process.exit(1);
  }

  const size = fs.statSync(zipPath).size;
  console.log(`Pacote gerado: ${path.relative(root, zipPath)} (${(size / 1024 / 1024).toFixed(2)} MB)`);
  console.log('Para instalar em outro servidor: descompacte, rode "npm ci", copie .env.example para .env e execute "npm start".');
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
