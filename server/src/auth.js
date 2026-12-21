import jwt from 'jsonwebtoken';

const DEFAULT_SECRET = 'vitrine-dev-secret-troque-em-producao';
const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_SECRET;

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET === DEFAULT_SECRET || process.env.JWT_SECRET.length < 16)) {
  throw new Error('JWT_SECRET é obrigatório em produção e deve ter ao menos 16 caracteres. Defina uma chave forte no ambiente (ex.: openssl rand -hex 32).');
}

export function signToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role, store_id: user.store_id },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function auth(required = true) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    if (!token) {
      if (!required) return next();
      return res.status(401).json({ error: 'Autenticação necessária.' });
    }

    try {
      req.user = jwt.verify(token, JWT_SECRET);
      return next();
    } catch {
      return res.status(401).json({ error: 'Token inválido ou expirado. Faça login novamente.' });
    }
  };
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Autenticação necessária.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Você não tem permissão para esta ação.' });
    }
    return next();
  };
}

export function canManageStore(user, storeId) {
  if (!user) return false;
  if (user.role === 'admin') return !user.store_id || Number(user.store_id) === Number(storeId);
  if (user.role === 'staff') return Number(user.store_id) === Number(storeId);
  return false;
}

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    store_id: user.store_id,
  };
}
