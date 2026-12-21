import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { auth, canManageStore, requireRole } from '../auth.js';
import { paymentConfig } from '../payments/mpClient.js';

export const paymentRoutes = Router();

paymentRoutes.get('/payments/config', (_req, res) => res.json(paymentConfig()));

const methodSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da forma de pagamento.').max(80),
  kind: z.enum(['pix', 'credit', 'debit', 'cash', 'voucher', 'other']).optional().default('other'),
  description: z.string().trim().max(300).optional().default(''),
  emoji: z.string().trim().max(8).optional().default('💳'),
  active: z.boolean().optional().default(true),
});

const storeMethodsSchema = z.object({
  methodIds: z.array(z.coerce.number().int().positive()).max(50),
});

function badRequest(res, error) {
  return res.status(400).json({ error: error.issues?.[0]?.message || 'Dados inválidos.' });
}

function isPlatformAdmin(user) {
  return Boolean(user && user.role === 'admin' && !user.store_id);
}

// Catálogo de formas de pagamento. Com storeId, devolve apenas as aceitas pela loja.
paymentRoutes.get('/payment-methods', auth(false), (req, res) => {
  const showAll = req.query.all === '1' && isPlatformAdmin(req.user);
  const parsedStoreId = Number(req.query.storeId);
  const storeId = Number.isInteger(parsedStoreId) && parsedStoreId > 0 ? parsedStoreId : null;
  const conditions = [];
  const params = {};

  if (!showAll) conditions.push('pm.active = 1');
  if (storeId) {
    conditions.push('spm.store_id = @storeId');
    params.storeId = storeId;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const join = storeId
    ? 'LEFT JOIN store_payment_methods spm ON spm.payment_method_id = pm.id AND spm.store_id = @storeId'
    : 'LEFT JOIN store_payment_methods spm ON spm.payment_method_id = pm.id AND 0';

  const rows = db.prepare(`
    SELECT pm.*, CASE WHEN spm.payment_method_id IS NULL THEN 0 ELSE 1 END AS accepted
    FROM payment_methods pm
    ${join}
    ${where}
    GROUP BY pm.id
    ORDER BY pm.name
  `).all(params);

  return res.json(rows.map((row) => ({ ...row, active: Boolean(row.active), accepted: Boolean(row.accepted) })));
});

paymentRoutes.post('/payment-methods', auth(), requireRole('admin'), (req, res) => {
  if (!isPlatformAdmin(req.user)) {
    return res.status(403).json({ error: 'Somente o administrador da plataforma pode cadastrar formas de pagamento.' });
  }
  const parsed = methodSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  const data = parsed.data;
  if (db.prepare('SELECT id FROM payment_methods WHERE name = ? COLLATE NOCASE').get(data.name)) {
    return res.status(409).json({ error: 'Esta forma de pagamento já está cadastrada.' });
  }

  const result = db.prepare(`
    INSERT INTO payment_methods (name, kind, description, emoji, active)
    VALUES (@name, @kind, @description, @emoji, @active)
  `).run({ ...data, active: data.active ? 1 : 0 });

  const created = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(result.lastInsertRowid);
  return res.status(201).json({ ...created, active: Boolean(created.active) });
});

paymentRoutes.patch('/payment-methods/:id', auth(), requireRole('admin'), (req, res) => {
  if (!isPlatformAdmin(req.user)) {
    return res.status(403).json({ error: 'Somente o administrador da plataforma pode editar formas de pagamento.' });
  }
  const method = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(req.params.id);
  if (!method) return res.status(404).json({ error: 'Forma de pagamento não encontrada.' });

  const parsed = methodSchema.partial().safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const data = parsed.data;

  if (data.name && db.prepare('SELECT id FROM payment_methods WHERE name = ? COLLATE NOCASE AND id != ?').get(data.name, method.id)) {
    return res.status(409).json({ error: 'Esta forma de pagamento já está cadastrada.' });
  }

  db.prepare(`
    UPDATE payment_methods SET name=@name, kind=@kind, description=@description,
      emoji=@emoji, active=@active WHERE id=@id
  `).run({
    id: method.id,
    name: data.name ?? method.name,
    kind: data.kind ?? method.kind,
    description: data.description ?? method.description,
    emoji: data.emoji ?? method.emoji,
    active: data.active === undefined ? method.active : (data.active ? 1 : 0),
  });

  const updated = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(method.id);
  return res.json({ ...updated, active: Boolean(updated.active) });
});

// Desativa a forma de pagamento sem apagar o histórico dos pedidos.
paymentRoutes.delete('/payment-methods/:id', auth(), requireRole('admin'), (req, res) => {
  if (!isPlatformAdmin(req.user)) {
    return res.status(403).json({ error: 'Somente o administrador da plataforma pode remover formas de pagamento.' });
  }
  const method = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(req.params.id);
  if (!method) return res.status(404).json({ error: 'Forma de pagamento não encontrada.' });

  db.transaction(() => {
    db.prepare('UPDATE payment_methods SET active = 0 WHERE id = ?').run(method.id);
    db.prepare('DELETE FROM store_payment_methods WHERE payment_method_id = ?').run(method.id);
  })();

  return res.status(204).send();
});

// Define quais formas de pagamento uma loja aceita.
paymentRoutes.put('/stores/:id/payment-methods', auth(), requireRole('staff', 'admin'), (req, res) => {
  const store = db.prepare('SELECT id FROM stores WHERE id = ?').get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Loja não encontrada.' });
  if (!canManageStore(req.user, store.id)) {
    return res.status(403).json({ error: 'Sem permissão para editar as formas de pagamento desta loja.' });
  }

  const parsed = storeMethodsSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const methodIds = [...new Set(parsed.data.methodIds)];

  for (const id of methodIds) {
    const method = db.prepare('SELECT id FROM payment_methods WHERE id = ? AND active = 1').get(id);
    if (!method) return res.status(400).json({ error: `Forma de pagamento ${id} não está disponível.` });
  }

  db.transaction(() => {
    db.prepare('DELETE FROM store_payment_methods WHERE store_id = ?').run(store.id);
    const insert = db.prepare('INSERT INTO store_payment_methods (store_id, payment_method_id) VALUES (?, ?)');
    for (const id of methodIds) insert.run(store.id, id);
  })();

  return res.json({ storeId: store.id, methodIds });
});
