const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'vitrine_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique se a API está rodando.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `Erro ${response.status} na requisição.`);
  return data;
}

export const get = (path) => api(path);
export const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });
export const patch = (path, body) => api(path, { method: 'PATCH', body: JSON.stringify(body) });
export const put = (path, body) => api(path, { method: 'PUT', body: JSON.stringify(body) });
export const del = (path) => api(path, { method: 'DELETE' });

export async function uploadImage(file) {
  const formData = new FormData();
  formData.append('image', file);
  const token = getToken();
  let response;
  try {
    response = await fetch(`${BASE}/uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
  } catch {
    throw new Error('Não foi possível enviar a imagem.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'Erro ao enviar a imagem.');
  return data.url;
}

export const money = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const paymentStatusMeta = {
  pending: { label: 'Aguardando pagamento', tone: 'warning' },
  paid: { label: 'Pago', tone: 'success' },
  refunded: { label: 'Reembolsado', tone: 'info' },
  failed: { label: 'Pagamento falhou', tone: 'danger' },
};

export const statusMeta = {
  pending: { label: 'Aguardando loja', tone: 'warning', step: 0 },
  accepted: { label: 'Pedido aceito', tone: 'info', step: 1 },
  preparing: { label: 'Em preparo', tone: 'info', step: 2 },
  ready: { label: 'Pronto para retirada', tone: 'success', step: 3 },
  out_for_delivery: { label: 'A caminho do ponto', tone: 'info', step: 4 },
  delivered: { label: 'Entregue', tone: 'success', step: 5 },
  completed: { label: 'Reserva retirada', tone: 'success', step: 5 },
  cancelled: { label: 'Cancelado', tone: 'danger', step: -1 },
};
