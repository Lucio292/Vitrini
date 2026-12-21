import crypto from 'node:crypto';

const API = 'https://api.mercadopago.com';

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export class PaymentProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'PaymentProviderError';
    this.status = status;
  }
}

export function isOnlinePaymentMethod(kind) {
  return ['pix', 'credit', 'debit'].includes(kind);
}

export function paymentMode() {
  return process.env.MP_ACCESS_TOKEN?.trim() ? 'mercadopago' : 'simulation';
}

// URL pública do app. Em produção no Render, RENDER_EXTERNAL_URL é definido automaticamente.
export function publicBaseUrl() {
  const url = process.env.PUBLIC_URL?.trim() || process.env.RENDER_EXTERNAL_URL?.trim() || '';
  return url.replace(/\/$/, '');
}

export function paymentConfig() {
  const token = process.env.MP_ACCESS_TOKEN?.trim();
  const publicKey = process.env.MP_PUBLIC_KEY?.trim() || '';
  const publicUrl = publicBaseUrl();
  return {
    mode: paymentMode(),
    configured: Boolean(token),
    publicKey,
    label: token ? 'Mercado Pago' : 'Simulação (configure o Mercado Pago para cobrar online)',
    checkoutUrl: token ? 'https://www.mercadopago.com.br' : '',
    returnUrl: publicUrl ? `${publicUrl}/pedidos` : '',
  };
}

export async function request(path, { method = 'GET', body, idempotencyKey } = {}, tokenOverride) {
  const token = tokenOverride || process.env.MP_ACCESS_TOKEN?.trim();
  if (!token) throw new PaymentProviderError('Mercado Pago não configurado.', 503);

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;

  let response;
  try {
    response = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new PaymentProviderError('Não foi possível conectar ao Mercado Pago.');
  }

  const text = await response.text();
  const data = text ? safeJson(text) : null;
  if (!response.ok) {
    const message = data?.message || data?.error || `HTTP ${response.status}`;
    const apiError = data?.errors?.length ? data.errors[0] : null;
    const cause = apiError?.description || (Array.isArray(data?.cause) ? data.cause.map((item) => item.description).filter(Boolean).join('; ') : '');
    const hint = /invalid access token/i.test(message) ? ' (use o access token de teste que começa com TEST-)' : '';
    throw new PaymentProviderError(`Mercado Pago: ${message}${cause ? ` — ${cause}` : ''}${hint}`);
  }
  return data;
}

function money(value) {
  return Math.round(Number(value) * 100) / 100;
}

function paymentPayload({ order, method, payer }) {
  const common = {
    transaction_amount: money(order.total),
    description: `Pedido ${order.code} - ${order.store_name}`,
    external_reference: order.code,
    notification_url: process.env.MP_NOTIFICATION_URL?.trim() || undefined,
    payer: {
      email: payer.email,
      first_name: payer.firstName,
    },
  };

  if (method.kind === 'pix') {
    return { ...common, payment_method_id: 'pix' };
  }

  if (!payer.cardToken) {
    throw new PaymentProviderError('Informe os dados do cartão para pagar online.', 400);
  }
  return {
    ...common,
    token: payer.cardToken,
    payment_method_id: payer.paymentMethodId || undefined,
    installments: payer.installments ? Number(payer.installments) : 1,
    issuer_id: payer.issuerId ? Number(payer.issuerId) : undefined,
  };
}

export async function createPayment({ order, method, payer }, tokenOverride) {
  const idempotencyKey = `${order.code}-${method.kind}-${money(order.total)}`;
  const data = await request('/v1/payments', {
    method: 'POST',
    body: paymentPayload({ order, method, payer }),
    idempotencyKey,
  }, tokenOverride);
  return normalizePayment(data);
}

export async function getPayment(paymentId, tokenOverride) {
  return normalizePayment(await request(`/v1/payments/${encodeURIComponent(paymentId)}`, {}, tokenOverride));
}

export async function refundPayment(paymentId, tokenOverride) {
  return normalizeRefund(await request(`/v1/payments/${encodeURIComponent(paymentId)}/refunds`, {
    method: 'POST',
    body: {},
  }, tokenOverride));
}

export function normalizePayment(data) {
  const point = data?.point_of_interaction?.transaction_data;
  return {
    id: String(data?.id ?? ''),
    status: data?.status || 'pending',
    statusDetail: data?.status_detail || '',
    amount: money(data?.transaction_amount ?? 0),
    externalReference: data?.external_reference || '',
    pixQrCode: point?.qr_code || '',
    pixQrCodeBase64: point?.qr_code_base64 || '',
    checkoutUrl: point?.ticket_url || data?.links?.[0] || '',
  };
}

function normalizeRefund(data) {
  return {
    id: String(data?.id ?? ''),
    status: data?.status || '',
    amount: money(data?.amount ?? 0),
    paymentId: String(data?.payment_id ?? ''),
  };
}

function parseSignature(header) {
  const parsed = {};
  for (const part of String(header || '').split(',')) {
    const [key, value] = part.split('=');
    if (key && value) parsed[key.trim()] = value.trim();
  }
  return parsed;
}

export function verifyWebhookSignature({ header, requestId, ts, dataId }, secretOverride) {
  const secret = secretOverride || process.env.MP_WEBHOOK_SECRET?.trim();
  if (!secret) return true; // Sem segredo configurado, a notificação ainda consulta a API do MP.
  const parts = parseSignature(header);
  if (!parts.ts || !parts.v1) return false;
  if (ts && parts.ts !== ts) return false;

  const manifest = `id:${dataId};request-id:${requestId};ts:${parts.ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  return parts.v1.split(',').some((value) => {
    const a = Buffer.from(value);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}
