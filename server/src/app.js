import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auth } from './auth.js';
import { authRoutes } from './routes/authRoutes.js';
import { catalogRoutes } from './routes/catalogRoutes.js';
import { orderRoutes } from './routes/orderRoutes.js';
import { paymentRoutes } from './routes/paymentRoutes.js';
import { checkoutRoutes } from './routes/checkoutRoutes.js';
import { paymentConfig } from './payments/mpClient.js';
import { ensureSeedAssets, uploadsDir } from './storage.js';
import { rateLimit } from './rateLimit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';

ensureSeedAssets();

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase() || '.jpg';
      callback(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      callback(null, true);
    } else {
      callback(new Error('Formato não suportado. Use JPG, PNG, WEBP ou GIF.'));
    }
  },
});

export const app = express();
app.disable('x-powered-by');
if (isProduction) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "img-src 'self' data: blob:",
        "font-src 'self' https://fonts.gstatic.com data:",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "script-src 'self' https://sdk.mercadopago.com https://*.mercadopago.com https://*.mlstatic.com",
        "connect-src 'self' https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com",
        "frame-src 'self' https://*.mercadopago.com https://*.mercadopago.com.br https://*.mercadolibre.com https://*.mlstatic.com",
      ].join('; ')
    );
  }
  next();
});

// Em produção, sem CORS_ORIGIN o app é servido apenas na mesma origem (sem cabeçalhos CORS).
const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map((item) => item.trim()).filter(Boolean);
if (allowedOrigins.length) app.use(cors({ origin: allowedOrigins }));
else if (!isProduction) app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'vitrine-api', payments: paymentConfig() }));

// Limita tentativas de login e cadastro por IP (proteção básica contra abuso).
const loginLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 30, message: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.' });
const registerLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20, message: 'Muitos cadastros a partir deste dispositivo. Aguarde alguns minutos.' });
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/register', registerLimiter);

app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', fallthrough: true }));
app.post('/api/uploads', auth(), upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Nenhuma imagem foi enviada.' });
  return res.status(201).json({ url: `/uploads/${req.file.filename}` });
});
app.use('/api/auth', authRoutes);
app.use('/api', paymentRoutes);
app.use('/api', catalogRoutes);
app.use('/api', orderRoutes);
app.use('/api', checkoutRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint não encontrado.' }));
app.use('/uploads', (_req, res) => res.status(404).json({ error: 'Imagem não encontrada.' }));

const distDir = path.resolve(__dirname, '..', '..', 'web', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('sw.js') || filePath.endsWith('index.html') || filePath.endsWith('manifest.webmanifest')) {
        res.setHeader('Cache-Control', 'no-cache');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));
  app.get('*', (req, res) => {
    // Arquivos inexistentes (com extensão) respondem 404 em vez do HTML do app.
    if (path.extname(req.path)) return res.status(404).type('text/plain').send('Not found');
    return res.sendFile(path.join(distDir, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } });
  });
}

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError || error.message?.includes('Formato não suportado')) {
    return res.status(400).json({ error: error.message });
  }
  console.error(error);
  return res.status(500).json({ error: 'Erro interno do servidor.' });
});
