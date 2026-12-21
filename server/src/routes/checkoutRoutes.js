import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { auth, canManageStore } from '../auth.js';
import {
  createPayment,
  getPayment,
  isOnlinePaymentMethod,
  paymentMode,
  PaymentProviderError,
  verifyWebhookSignature,
} from '../payments/mpClient.js';

export const checkoutRoutes = Router();

const cardTokenSchema = z.object({
  cardToken: z.string().trim().min(1),
  paymentMethodId: z.string().trim().max(80).optional(),
  installments: z.coerce.number().int().min(1).max(24).optional(),
  issuerId: z.coerce.number().int().positive().optional(),
});

const payerFromUser = (user, extra) => ({
  email: user.email,
  firstName: String(user.name || 'Cliente').split(' ')[0],
  ...extra,
});

function badRequest(res, error) {
  return res.status(400).json({ error: error.issues?.[0]?.message || 'Dados inválidos.' });
}

function onlineRow(order) {
  return db.prepare(`
    SELECT * FROM online_payments
    WHERE order_id = ? AND status NOT IN ('rejected', 'cancelled', 'refunded')
    ORDER BY id DESC LIMIT 1
  `).get(order.id);
}

function serialize(row) {
  if (!row) return null;
  return {
    id: row.id,
    provider: row.provider,
    providerPaymentId: row.provider_payment_id,
    status: row.status,
    statusDetail: row.status_detail,
    amount: row.amount,
    kind: row.kind,
    pixQrCode: row.qr_code,
    pixQrCodeBase64: row.qr_code_base64,
    checkoutUrl: row.checkout_url,
    refundId: row.refund_id,
  };
}

function mapPaymentStatus(status) {
  if (['approved', 'approved_partial', 'reverted'].includes(status)) return status === 'reverted' ? 'refunded' : 'paid';
  if (['rejected', 'cancelled', 'charged_back'].includes(status)) return 'failed';
  if (['refunded'].includes(status)) return 'refunded';
  return 'pending';
}

function addEvent(orderId, message) {
  db.prepare('INSERT INTO order_events (order_id, status, message) VALUES (?, ?, ?)')
    .run(orderId, 'pending', message);
}

function effectiveConfig(order) {
  return {
    token: process.env.MP_ACCESS_TOKEN?.trim() || '',
    webhookSecret: process.env.MP_WEBHOOK_SECRET?.trim() || '',
  };
}

// Cliente inicia a cobrança online (PIX ou cartão) de um pedido pendente.
checkoutRoutes.post('/orders/:id/pay', auth(), async (req, res) => {
  const order = db.prepare(`
    SELECT o.*, s.name AS store_name, pm.kind AS payment_kind
    FROM orders o
    JOIN stores s ON s.id = o.store_id
    LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
    WHERE o.id = ?
  `).get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
  if (order.customer_id !== req.user.id) return res.status(403).json({ error: 'Este pedido não é seu.' });
  if (order.status !== 'pending') return res.status(409).json({ error: 'Este pedido não aceita mais pagamento.' });
  if (!isOnlinePaymentMethod(order.payment_kind)) {
    return res.status(400).json({ error: 'Esta forma de pagamento é paga na loja, não online.' });
  }

  const existing = onlineRow(order);
  if (existing && !['rejected', 'cancelled', 'refunded'].includes(existing.status)) {
    return res.json(hydrate(order, existing));
  }

  let extra = {};
  if (order.payment_kind !== 'pix') {
    const parsed = cardTokenSchema.safeParse(req.body || {});
    if (!parsed.success) return badRequest(res, parsed.error);
    extra = parsed.data;
  }

  const config = effectiveConfig(order);
  const idempotencyKey = `${order.code}-${order.payment_kind}-${Math.round(order.total * 100)}`;

  if (!config.token) {
    const simulated = db.prepare(`
      INSERT INTO online_payments
        (order_id, provider, status, status_detail, amount, kind, idempotency_key, checkout_url)
      VALUES (?, 'simulation', 'pending', 'simulation', ?, ?, ?, ?)
    `).run(
      order.id,
      order.total,
      order.payment_kind,
      idempotencyKey,
      process.env.PUBLIC_URL ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/pedidos` : '',
    );
    addEvent(order.id, 'Pagamento online em modo simulação. Use o painel da loja para confirmar.');
    return res.status(201).json(hydrate(order, db.prepare('SELECT * FROM online_payments WHERE id = ?').get(simulated.lastInsertRowid)));
  }

  try {
    const payment = await createPayment({
      order,
      method: { kind: order.payment_kind },
      payer: payerFromUser(req.user, extra),
    }, config.token);
    const result = db.prepare(`
      INSERT INTO online_payments
        (order_id, provider, provider_payment_id, status, status_detail, amount, kind,
          qr_code, qr_code_base64, checkout_url, idempotency_key)
      VALUES (?, 'mercadopago', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.id,
      payment.id,
      payment.status,
      payment.statusDetail,
      payment.amount || order.total,
      order.payment_kind,
      payment.pixQrCode,
      payment.pixQrCodeBase64,
      payment.checkoutUrl,
      idempotencyKey,
    );
    addEvent(order.id, `Cobrança ${order.payment_kind === 'pix' ? 'PIX' : 'de cartão'} criada no Mercado Pago.`);
    return res.status(201).json(hydrate(order, db.prepare('SELECT * FROM online_payments WHERE id = ?').get(result.lastInsertRowid)));
  } catch (error) {
    if (error instanceof PaymentProviderError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    return res.status(502).json({ error: 'Não foi possível criar a cobrança online.' });
  }
});

checkoutRoutes.get('/orders/:id/payment', auth(), (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
  if (order.customer_id !== req.user.id && !canManageStore(req.user, order.store_id)) {
    return res.status(403).json({ error: 'Sem permissão para ver este pagamento.' });
  }
  return res.json(serialize(onlineRow(order)));
});

// Consulta/status e confirmação manual para o modo simulação.
checkoutRoutes.post('/orders/:id/payment/confirm', auth(), (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' });
  if (!canManageStore(req.user, order.store_id)) {
    return res.status(403).json({ error: 'Somente a loja pode confirmar este pagamento.' });
  }
  const payment = onlineRow(order);
  if (!payment) return res.status(404).json({ error: 'Pagamento online não encontrado.' });
  if (payment.provider !== 'simulation') {
    return res.status(400).json({ error: 'Pagamentos reais são confirmados automaticamente pelo Mercado Pago.' });
  }

  db.transaction(() => {
    db.prepare("UPDATE online_payments SET status = 'approved', status_detail = 'simulated', updated_at = datetime('now') WHERE id = ?")
      .run(payment.id);
    db.prepare("UPDATE orders SET payment_status = 'paid', updated_at = datetime('now') WHERE id = ?")
      .run(order.id);
    addEvent(order.id, 'Pagamento simulado confirmado pela loja.');
  })();

  return res.json(serialize(db.prepare('SELECT * FROM online_payments WHERE id = ?').get(payment.id)));
});

// Webhook do Mercado Pago. Sempre consulta a API para evitar aceitar dados forjados.
checkoutRoutes.post('/webhooks/mercadopago', async (req, res) => {
  const query = req.query || {};
  const body = req.body || {};
  const dataId = String(query['data.id'] || body?.data?.id || body?.id || '');
  const requestId = String(req.headers['x-request-id'] || '');
  const ts = String(query.ts || '');
  const signature = req.headers['x-signature'];

  if (!dataId) return res.status(400).json({ error: 'Notificação sem identificador.' });
  const config = effectiveConfig({});
  const valid = verifyWebhookSignature({ header: signature, requestId, ts, dataId }, config.webhookSecret);
  if (!valid) return res.status(401).json({ error: 'Assinatura inválida.' });

  if (!config.token) return res.json({ received: true, ignored: true });

  try {
    const payment = await getPayment(dataId, config.token);
    const row = db.prepare(`SELECT * FROM online_payments WHERE provider_payment_id = ? OR order_id = ? ORDER BY id DESC LIMIT 1`)
      .get(payment.id, order?.id || -1);
    if (!row) return res.json({ received: true, ignored: true });

    const nextPaymentStatus = mapPaymentStatus(payment.status);
    db.transaction(() => {
      db.prepare(`
        UPDATE online_payments SET status = ?, status_detail = ?, amount = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(payment.status, payment.statusDetail, payment.amount || row.amount, row.id);
      db.prepare("UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?")
        .run(nextPaymentStatus, row.order_id);
      if (payment.status === 'approved' && nextPaymentStatus === 'paid') {
        const already = db.prepare(`SELECT id FROM order_events WHERE order_id = ? AND message = ?`)
          .get(row.order_id, 'Pagamento aprovado automaticamente pelo Mercado Pago.');
        if (!already) addEvent(row.order_id, 'Pagamento aprovado automaticamente pelo Mercado Pago.');
      }
    })();

    return res.json({ received: true, paymentId: payment.id, status: payment.status });
  } catch (error) {
    if (error instanceof PaymentProviderError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    return res.status(502).json({ error: 'Não foi possível processar a notificação.' });
  }
});

function hydrate(order, payment) {
  return {
    orderId: order.id,
    orderCode: order.code,
    orderStatus: order.status,
    paymentStatus: order.payment_status,
    payment: serialize(payment),
  };
}
