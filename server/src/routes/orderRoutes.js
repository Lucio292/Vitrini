import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { auth, canManageStore, requireRole } from '../auth.js';
import { refundPayment, PaymentProviderError } from '../payments/mpClient.js';

export const orderRoutes = Router();

const orderSelect = `
  SELECT o.*,
    s.name AS store_name, s.emoji AS store_emoji, s.color AS store_color,
    s.image_url AS store_image_url,
    s.unit AS store_unit, s.floor AS store_floor,
    c.name AS customer_name,
    dp.name AS delivery_point_name, dp.floor AS delivery_point_floor,
    pm.name AS payment_method_name, pm.emoji AS payment_method_emoji, pm.kind AS payment_method_kind
  FROM orders o
  JOIN stores s ON s.id = o.store_id
  JOIN users c ON c.id = o.customer_id
  LEFT JOIN delivery_points dp ON dp.id = o.delivery_point_id
  LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
`;

const createOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().min(1).max(99),
    notes: z.string().trim().max(200).optional().default(''),
  })).min(1, 'Adicione ao menos um item ao pedido.'),
  type: z.enum(['delivery', 'reservation']),
  deliveryPointId: z.coerce.number().int().positive().optional().nullable(),
  paymentMethodId: z.coerce.number().int().positive('Escolha uma forma de pagamento.'),
  scheduledFor: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(500).optional().default(''),
});

const statusSchema = z.object({
  status: z.enum(['accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'completed', 'cancelled']),
  message: z.string().trim().max(200).optional().default(''),
});

const paymentSchema = z.object({
  status: z.enum(['pending', 'paid', 'refunded', 'failed']),
});

const transitions = {
  pending: ['accepted', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'completed', 'cancelled'],
  out_for_delivery: ['delivered'],
  delivered: [],
  completed: [],
  cancelled: [],
};

function badRequest(res, error) {
  return res.status(400).json({ error: error.issues?.[0]?.message || 'Dados inválidos.' });
}

function hydrate(row) {
  if (!row) return null;
  return {
    ...row,
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(row.id),
    events: db.prepare('SELECT status, message, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(row.id),
  };
}

function findOrder(id) {
  return db.prepare(`${orderSelect} WHERE o.id = ?`).get(id);
}

function generateCode() {
  const date = new Date();
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const code = `VT-${ymd}-${suffix}`;
  const exists = db.prepare('SELECT id FROM orders WHERE code = ?').get(code);
  return exists ? generateCode() : code;
}

orderRoutes.post('/orders', auth(), requireRole('customer'), (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const data = parsed.data;

  if (data.type === 'delivery' && !data.deliveryPointId) {
    return res.status(400).json({ error: 'Escolha um ponto de entrega dentro do shopping.' });
  }
  if (data.deliveryPointId && !db.prepare('SELECT id FROM delivery_points WHERE id = ? AND active = 1').get(data.deliveryPointId)) {
    return res.status(404).json({ error: 'Ponto de entrega não encontrado.' });
  }

  let createdId;
  try {
    db.transaction(() => {
      let storeId = null;
      let total = 0;
      const resolved = [];

      for (const item of data.items) {
        const product = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(item.productId);
        if (!product) throw new Error(`Produto ${item.productId} indisponível.`);
        if (storeId === null) storeId = product.store_id;
        if (product.store_id !== storeId) throw new Error('Todos os itens devem ser da mesma loja.');
        if (product.stock < item.quantity) throw new Error(`Estoque insuficiente para ${product.name}.`);

        total += product.price * item.quantity;
        resolved.push({ product, quantity: item.quantity, notes: item.notes });
      }

      const paymentMethod = db.prepare(`
        SELECT pm.id FROM payment_methods pm
        JOIN store_payment_methods spm ON spm.payment_method_id = pm.id
        WHERE pm.id = ? AND pm.active = 1 AND spm.store_id = ?
      `).get(data.paymentMethodId, storeId);
      if (!paymentMethod) throw new Error('Forma de pagamento não aceita por esta loja.');

      const result = db.prepare(`
        INSERT INTO orders (code, customer_id, store_id, type, delivery_point_id, payment_method_id,
          scheduled_for, notes, total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        generateCode(),
        req.user.id,
        storeId,
        data.type,
        data.deliveryPointId ?? null,
        paymentMethod.id,
        data.scheduledFor ?? null,
        data.notes,
        Math.round(total * 100) / 100
      );
      createdId = Number(result.lastInsertRowid);

      const insertItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const decrement = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
      for (const item of resolved) {
        insertItem.run(createdId, item.product.id, item.product.name, item.quantity, item.product.price, item.notes);
        decrement.run(item.quantity, item.product.id);
      }

      db.prepare('INSERT INTO order_events (order_id, status, message) VALUES (?, ?, ?)')
        .run(createdId, 'pending', 'Pedido enviado à loja.');
    })();
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Não foi possível criar o pedido.' });
  }

  return res.status(201).json(hydrate(findOrder(createdId)));
});

orderRoutes.get('/orders/my', auth(), (req, res) => {
  const rows = db.prepare(`${orderSelect} WHERE o.customer_id = ? ORDER BY o.created_at DESC, o.id DESC`).all(req.user.id);
  return res.json(rows.map(hydrate));
});

orderRoutes.get('/orders/store', auth(), requireRole('staff', 'admin'), (req, res) => {
  const storeId = req.user.store_id || req.query.storeId;
  if (!storeId) return res.status(400).json({ error: 'Informe a loja (storeId).' });
  if (!canManageStore(req.user, storeId)) return res.status(403).json({ error: 'Sem permissão para ver estes pedidos.' });

  const params = { storeId: Number(storeId) };
  let filter = '';
  if (req.query.status) {
    filter = ' AND o.status = @status';
    params.status = String(req.query.status);
  }
  const rows = db.prepare(`${orderSelect} WHERE o.store_id = @storeId ${filter} ORDER BY o.created_at DESC, o.id DESC`).all(params);
  return res.json(rows.map(hydrate));
});

orderRoutes.get('/orders/:id', auth(), (req, res) => {
  const order = findOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
  const isOwner = order.customer_id === req.user.id;
  if (!isOwner && !canManageStore(req.user, order.store_id)) {
    return res.status(403).json({ error: 'Sem permissão para ver este pedido.' });
  }
  return res.json(hydrate(order));
});

orderRoutes.patch('/orders/:id/status', auth(), requireRole('staff', 'admin'), (req, res) => {
  const order = findOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
  if (!canManageStore(req.user, order.store_id)) return res.status(403).json({ error: 'Sem permissão para alterar este pedido.' });

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const { status, message } = parsed.data;

  if (!transitions[order.status].includes(status)) {
    return res.status(409).json({ error: `Não é possível mudar de "${order.status}" para "${status}".` });
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE orders SET status = ?,
        payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(status, order.id);
    db.prepare('INSERT INTO order_events (order_id, status, message) VALUES (?, ?, ?)').run(order.id, status, message);
    if (status === 'cancelled') {
      const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(order.id);
      const restore = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
      for (const item of items) restore.run(item.quantity, item.product_id);
    }
  })();

  return res.json(hydrate(findOrder(order.id)));
});

orderRoutes.patch('/orders/:id/payment', auth(), requireRole('staff', 'admin'), (req, res) => {
  const order = findOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
  if (!canManageStore(req.user, order.store_id)) {
    return res.status(403).json({ error: 'Sem permissão para alterar o pagamento deste pedido.' });
  }
  if (order.status === 'cancelled') {
    return res.status(409).json({ error: 'Não é possível alterar o pagamento de um pedido cancelado.' });
  }

  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  db.prepare("UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(parsed.data.status, order.id);
  return res.json(hydrate(findOrder(order.id)));
});

orderRoutes.post('/orders/:id/cancel', auth(), async (req, res) => {
  const order = findOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });

  const isOwner = order.customer_id === req.user.id;
  const isStore = canManageStore(req.user, order.store_id);
  if (!isOwner && !isStore) return res.status(403).json({ error: 'Sem permissão para cancelar este pedido.' });
  if (!['pending', 'accepted'].includes(order.status)) {
    return res.status(409).json({ error: 'Este pedido não pode mais ser cancelado. Fale com a loja.' });
  }

  const online = db.prepare(`
    SELECT * FROM online_payments WHERE order_id = ? AND provider = 'mercadopago'
      AND status NOT IN ('refunded', 'rejected', 'cancelled') ORDER BY id DESC LIMIT 1
  `).get(order.id);
  let refundError = '';
  if (online?.provider_payment_id && order.payment_status === 'paid') {
    try {
      const refund = await refundPayment(online.provider_payment_id);
      db.prepare("UPDATE online_payments SET refund_id = ?, status = 'refunded', updated_at = datetime('now') WHERE id = ?")
        .run(refund.id, online.id);
    } catch (error) {
      refundError = error instanceof PaymentProviderError ? error.message : 'Falha ao reembolsar.';
      return res.status(502).json({ error: `Não foi possível cancelar: ${refundError}` });
    }
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE orders SET status = 'cancelled',
        payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(order.id);
    db.prepare("INSERT INTO order_events (order_id, status, message) VALUES (?, 'cancelled', ?)")
      .run(order.id, isOwner ? 'Cancelado pelo cliente.' : 'Cancelado pela loja.');
    const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(order.id);
    const restore = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
    for (const item of items) restore.run(item.quantity, item.product_id);
  })();

  return res.json(hydrate(findOrder(order.id)));
});
