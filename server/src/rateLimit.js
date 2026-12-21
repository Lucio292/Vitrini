// Rate limit simples em memória (suficiente para uma instância única com SQLite).
const buckets = new Map();

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'desconhecido';
}

export function rateLimit({ windowMs, max, message }) {
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.method}:${req.baseUrl}${req.path}:${clientIp(req)}`;
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
    } else {
      current.count += 1;
      if (current.count > max) {
        res.setHeader('Retry-After', String(Math.ceil((current.resetAt - now) / 1000)));
        return res.status(429).json({ error: message || 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' });
      }
    }
    return next();
  };
}

// Limpeza periódica para não acumular chaves antigas em memória.
const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, value] of buckets) {
    if (value.resetAt <= now) buckets.delete(key);
  }
}, 5 * 60 * 1000);
cleanup.unref?.();
