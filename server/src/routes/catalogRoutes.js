import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../db.js';
import { auth, canManageStore, requireRole } from '../auth.js';

export const catalogRoutes = Router();

const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === '' || /^\/uploads\/[A-Za-z0-9._/-]+$/.test(value) && !value.includes('..'), 'Endereço de imagem inválido. Envie a foto pelo formulário.')
  .optional()
  .nullable();

const storeSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500).optional().default(''),
  unit: z.string().trim().max(60).optional().default(''),
  floor: z.string().trim().max(40).optional().default(''),
  emoji: z.string().trim().max(8).optional().default('🏬'),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida.').optional().default('#ff6b35'),
  image_url: imageUrlSchema,
  active: z.boolean().optional().default(true),
});

const productSchema = z.object({
  store_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  price: z.coerce.number().nonnegative(),
  category: z.string().trim().min(2).max(60).optional().default('Geral'),
  emoji: z.string().trim().max(8).optional().default('🛍️'),
  image_url: imageUrlSchema,
  stock: z.coerce.number().int().nonnegative().optional().default(0),
  preparation_minutes: z.coerce.number().int().nonnegative().optional().default(10),
  active: z.boolean().optional().default(true),
});

const userSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(6),
  role: z.enum(['customer', 'staff', 'admin']),
  store_id: z.coerce.number().int().positive().optional().nullable(),
});

function badRequest(res, error) {
  return res.status(400).json({ error: error.issues?.[0]?.message || 'Dados inválidos.' });
}

function uniqueStoreSlug(name) {
  const root = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'loja';
  let slug = root;
  let suffix = 2;
  while (db.prepare('SELECT id FROM stores WHERE slug = ?').get(slug)) {
    slug = `${root}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

function storeWithStats(row) {
  const products = db.prepare('SELECT COUNT(*) AS count FROM products WHERE store_id = ? AND active = 1').get(row.id).count;
  return { ...row, product_count: products };
}

// Lojas
catalogRoutes.get('/stores', auth(false), (req, res) => {
  const showAll = req.query.all === '1' && req.user && req.user.role === 'admin' && !req.user.store_id;
  const rows = showAll
    ? db.prepare('SELECT * FROM stores ORDER BY name').all()
    : db.prepare('SELECT * FROM stores WHERE active = 1 ORDER BY name').all();
  return res.json(rows.map(storeWithStats));
});

catalogRoutes.get('/stores/:id', (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Loja não encontrada.' });

  const products = db.prepare(`
    SELECT * FROM products WHERE store_id = ? AND active = 1
    ORDER BY CASE WHEN stock > 0 THEN 0 ELSE 1 END, category, name
  `).all(store.id);
  return res.json({ ...storeWithStats(store), products });
});

catalogRoutes.post('/stores', auth(), requireRole('admin'), (req, res) => {
  if (req.user.store_id) return res.status(403).json({ error: 'Somente o administrador da plataforma pode criar lojas.' });
  const parsed = storeSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  const data = parsed.data;
  const slug = uniqueStoreSlug(data.name);

  try {
    const result = db.prepare(`
      INSERT INTO stores (name, slug, category, description, unit, floor, emoji, color, image_url, active)
      VALUES (@name, @slug, @category, @description, @unit, @floor, @emoji, @color, @image_url, @active)
    `).run({ ...data, slug, image_url: data.image_url || null, active: data.active ? 1 : 0 });
    const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(result.lastInsertRowid);
    // Toda loja nova já aceita as formas de pagamento ativas.
    db.prepare(`
      INSERT OR IGNORE INTO store_payment_methods (store_id, payment_method_id)
      SELECT ?, id FROM payment_methods WHERE active = 1
    `).run(store.id);
    return res.status(201).json(store);
  } catch (error) {
    console.error('create-store:', error);
    return res.status(409).json({ error: 'Não foi possível criar a loja. Verifique os dados.' });
  }
});

catalogRoutes.patch('/stores/:id', auth(), (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Loja não encontrada.' });
  if (!canManageStore(req.user, store.id)) return res.status(403).json({ error: 'Sem permissão para editar esta loja.' });

  const parsed = storeSchema.partial().safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const data = parsed.data;

  db.prepare(`
    UPDATE stores SET name=@name, category=@category, description=@description,
      unit=@unit, floor=@floor, emoji=@emoji, color=@color, image_url=@image_url,
      active=@active WHERE id=@id
  `).run({
    id: store.id,
    name: data.name ?? store.name,
    category: data.category ?? store.category,
    description: data.description ?? store.description,
    unit: data.unit ?? store.unit,
    floor: data.floor ?? store.floor,
    emoji: data.emoji ?? store.emoji,
    color: data.color ?? store.color,
    image_url: data.image_url !== undefined ? (data.image_url || null) : store.image_url,
    active: data.active === undefined ? store.active : (data.active ? 1 : 0),
  });

  return res.json(db.prepare('SELECT * FROM stores WHERE id = ?').get(store.id));
});

catalogRoutes.delete('/stores/:id', auth(), requireRole('admin'), (req, res) => {
  if (req.user.store_id) return res.status(403).json({ error: 'Somente o administrador da plataforma pode remover lojas.' });
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Loja não encontrada.' });
  const orders = db.prepare('SELECT COUNT(*) AS count FROM orders WHERE store_id = ?').get(store.id).count;
  if (orders > 0) return res.status(409).json({ error: 'Não é possível excluir uma loja que já possui pedidos. Desative-a em vez disso.' });

  db.transaction(() => {
    db.prepare('DELETE FROM users WHERE store_id = ?').run(store.id);
    db.prepare('DELETE FROM stores WHERE id = ?').run(store.id);
  })();
  return res.json({ ok: true });
});

// Produtos
catalogRoutes.get('/products', (req, res) => {
  const conditions = [];
  const params = {};
  if (req.query.storeId) {
    conditions.push('p.store_id = @storeId');
    params.storeId = Number(req.query.storeId);
  }
  if (!req.query.includeInactive) conditions.push('p.active = 1');
  if (req.query.search) {
    conditions.push('(LOWER(p.name) LIKE @search OR LOWER(p.category) LIKE @search)');
    params.search = `%${String(req.query.search).toLowerCase()}%`;
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT p.*, s.name AS store_name, s.emoji AS store_emoji, s.color AS store_color
    FROM products p JOIN stores s ON s.id = p.store_id
    ${where}
    ORDER BY p.store_id, p.category, p.name
  `).all(params);
  return res.json(rows);
});

catalogRoutes.get('/products/:id', (req, res) => {
  const product = db.prepare(`
    SELECT p.*, s.name AS store_name FROM products p
    JOIN stores s ON s.id = p.store_id WHERE p.id = ?
  `).get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Produto não encontrado.' });
  return res.json(product);
});

catalogRoutes.post('/products', auth(), requireRole('staff', 'admin'), (req, res) => {
  if (!canManageStore(req.user, req.body?.store_id)) {
    return res.status(403).json({ error: 'Sem permissão para cadastrar nesta loja.' });
  }
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  const data = parsed.data;
  const result = db.prepare(`
    INSERT INTO products (store_id, name, description, price, category, emoji, image_url, stock, preparation_minutes, active)
    VALUES (@store_id, @name, @description, @price, @category, @emoji, @image_url, @stock, @preparation_minutes, @active)
  `).run({ ...data, image_url: data.image_url || null, active: data.active ? 1 : 0 });
  return res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid));
});

catalogRoutes.patch('/products/:id', auth(), requireRole('staff', 'admin'), (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Produto não encontrado.' });
  if (!canManageStore(req.user, product.store_id)) return res.status(403).json({ error: 'Sem permissão para editar este produto.' });

  const parsed = productSchema.partial().safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const data = parsed.data;
  if (data.store_id && !canManageStore(req.user, data.store_id)) {
    return res.status(403).json({ error: 'Sem permissão para mover o produto para esta loja.' });
  }

  db.prepare(`
    UPDATE products SET store_id=@store_id, name=@name, description=@description, price=@price,
      category=@category, emoji=@emoji, image_url=@image_url, stock=@stock, preparation_minutes=@preparation_minutes,
      active=@active, updated_at=datetime('now')
    WHERE id=@id
  `).run({
    id: product.id,
    store_id: data.store_id ?? product.store_id,
    name: data.name ?? product.name,
    description: data.description ?? product.description,
    price: data.price ?? product.price,
    category: data.category ?? product.category,
    emoji: data.emoji ?? product.emoji,
    image_url: data.image_url !== undefined ? (data.image_url || null) : product.image_url,
    stock: data.stock ?? product.stock,
    preparation_minutes: data.preparation_minutes ?? product.preparation_minutes,
    active: data.active === undefined ? product.active : (data.active ? 1 : 0),
  });

  return res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(product.id));
});

catalogRoutes.delete('/products/:id', auth(), requireRole('staff', 'admin'), (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Produto não encontrado.' });
  if (!canManageStore(req.user, product.store_id)) return res.status(403).json({ error: 'Sem permissão para excluir este produto.' });

  db.prepare("UPDATE products SET active = 0, updated_at = datetime('now') WHERE id = ?").run(product.id);
  return res.status(204).send();
});

// Pontos de entrega
catalogRoutes.get('/delivery-points', (req, res) => {
  const rows = db.prepare('SELECT * FROM delivery_points WHERE active = 1 ORDER BY floor, name').all();
  return res.json(rows);
});

// Usuários operacionais (criados pelo admin da plataforma)
catalogRoutes.post('/users', auth(), requireRole('admin'), (req, res) => {
  if (req.user.store_id) return res.status(403).json({ error: 'Somente o administrador da plataforma pode criar usuários.' });
  const parsed = userSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const data = parsed.data;

  if (db.prepare('SELECT id FROM users WHERE email = ?').get(data.email.toLowerCase())) {
    return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
  }
  if (data.role === 'staff' && !data.store_id) {
    return res.status(400).json({ error: 'Funcionários devem estar associados a uma loja.' });
  }
  if (data.store_id && !db.prepare('SELECT id FROM stores WHERE id = ?').get(data.store_id)) {
    return res.status(404).json({ error: 'Loja não encontrada.' });
  }

  const storeId = data.role === 'customer' || (data.role === 'admin' && !data.store_id) ? null : data.store_id;
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, store_id)
    VALUES (?, ?, ?, ?, ?)
  `).run(data.name, data.email.toLowerCase(), bcrypt.hashSync(data.password, 10), data.role, storeId);

  const user = db.prepare('SELECT id, name, email, role, store_id FROM users WHERE id = ?').get(result.lastInsertRowid);
  return res.status(201).json(user);
});

catalogRoutes.delete('/users/:id', auth(), requireRole('admin'), (req, res) => {
  if (req.user.store_id) return res.status(403).json({ error: 'Acesso restrito ao administrador da plataforma.' });
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'Você não pode remover o seu próprio acesso.' });
  if (target.role === 'customer') return res.status(400).json({ error: 'Clientes devem ser removidos pela própria conta.' });

  db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
  return res.status(204).send();
});

catalogRoutes.get('/users', auth(), requireRole('admin'), (req, res) => {
  if (req.user.store_id) return res.status(403).json({ error: 'Acesso restrito ao administrador da plataforma.' });
  const roleFilter = req.query.role ? 'WHERE u.role = @role' : '';
  const rows = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.store_id, s.name AS store_name
    FROM users u LEFT JOIN stores s ON s.id = u.store_id
    ${roleFilter} ORDER BY u.name
  `).all(req.query.role ? { role: String(req.query.role) } : {});
  return res.json(rows);
});
