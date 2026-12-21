import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../db.js';
import { auth, publicUser, signToken } from '../auth.js';

export const authRoutes = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(80),
  email: z.string().trim().email('E-mail inválido.'),
  password: z.string().min(6, 'A senha deve ter ao menos 6 caracteres.'),
});

const loginSchema = z.object({
  email: z.string().trim().email('E-mail inválido.'),
  password: z.string().min(1, 'Informe sua senha.'),
});

const registerStoreSchema = z.object({
  ownerName: z.string().trim().min(2, 'Informe seu nome.').max(80),
  email: z.string().trim().email('E-mail inválido.'),
  password: z.string().min(6, 'A senha deve ter ao menos 6 caracteres.').max(100),
  storeName: z.string().trim().min(2, 'Informe o nome da loja.').max(100),
  category: z.string().trim().min(2, 'Informe a categoria da loja.').max(60),
  description: z.string().trim().max(500, 'A descrição deve ter até 500 caracteres.').optional().default(''),
  unit: z.string().trim().max(60).optional().default(''),
  floor: z.string().trim().max(40).optional().default(''),
  emoji: z.string().trim().max(8).optional().default('🏬'),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida.').optional().default('#ff6b35'),
});

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function uniqueStoreSlug(name) {
  const root = slugify(name) || 'loja';
  let slug = root;
  let suffix = 2;
  while (db.prepare('SELECT id FROM stores WHERE slug = ?').get(slug)) {
    slug = `${root}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

function badRequest(res, error) {
  return res.status(400).json({ error: error.issues?.[0]?.message || 'Dados inválidos.' });
}

authRoutes.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  const { name, email, password } = parsed.data;
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
  }

  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'customer')
  `).run(name, email.toLowerCase(), bcrypt.hashSync(password, 10));

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
  return res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// Cadastro autônomo de lojista: cria a loja, o administrador da loja e já
// habilita as formas de pagamento ativas para ela.
authRoutes.post('/register-store', (req, res) => {
  const parsed = registerStoreSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  const data = parsed.data;
  const email = data.email.toLowerCase();
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
  }

  try {
    const ids = db.transaction(() => {
      const slug = uniqueStoreSlug(data.storeName);
      const storeResult = db.prepare(`
        INSERT INTO stores (name, slug, category, description, unit, floor, emoji, color, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
      `).run(data.storeName, slug, data.category, data.description || '', data.unit || '', data.floor || '', data.emoji || '🏬', data.color || '#ff6b35');
      const storeId = Number(storeResult.lastInsertRowid);

      db.prepare(`
        INSERT INTO store_payment_methods (store_id, payment_method_id)
        SELECT ?, id FROM payment_methods WHERE active = 1
      `).run(storeId);

      const userResult = db.prepare(`
        INSERT INTO users (name, email, password_hash, role, store_id) VALUES (?, ?, ?, 'admin', ?)
      `).run(data.ownerName, email, bcrypt.hashSync(data.password, 10), storeId);

      return { storeId, userId: Number(userResult.lastInsertRowid) };
    })();

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ids.userId);
    const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(ids.storeId);
    return res.status(201).json({ token: signToken(user), user: publicUser(user), store });
  } catch (error) {
    console.error('register-store:', error);
    return res.status(409).json({ error: 'Não foi possível cadastrar a loja. Verifique os dados e tente novamente.' });
  }
});

authRoutes.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email.toLowerCase());
  if (!user || !bcrypt.compareSync(parsed.data.password, user.password_hash)) {
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }

  return res.json({ token: signToken(user), user: publicUser(user) });
});

authRoutes.get('/me', auth(), (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(401).json({ error: 'Usuário não encontrado.' });
  return res.json({ user: publicUser(user) });
});
