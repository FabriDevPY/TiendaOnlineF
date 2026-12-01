const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
} catch (_) {}

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'nexus-dev-secret-change-me';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';
const ADMIN_ID = 1;

function isAdminUser(userOrAuth) {
  if (!userOrAuth) return false;
  const id = Number(userOrAuth.id != null ? userOrAuth.id : userOrAuth.sub);
  return id === ADMIN_ID;
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      correo: user.correo,
      nombre: user.nombre_completo,
      rol_id: user.rol_id,
      isAdmin: isAdminUser(user)
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

function getBearerToken(req) {
  const header = req.headers.authorization || req.headers.Authorization;
  if (!header) return null;
  const [type, token] = String(header).split(' ');
  if (type !== 'Bearer' || !token) return null;
  return token;
}

function requireAuth(req) {
  const token = getBearerToken(req);
  if (!token) {
    const err = new Error('No autenticado');
    err.status = 401;
    throw err;
  }
  try {
    return verifyToken(token);
  } catch {
    const err = new Error('Sesión inválida o expirada');
    err.status = 401;
    throw err;
  }
}

function requireAdmin(req) {
  const auth = requireAuth(req);
  if (!isAdminUser(auth)) {
    const err = new Error('Acceso solo para el administrador (id 1)');
    err.status = 403;
    throw err;
  }
  return auth;
}

module.exports = {
  ADMIN_ID,
  isAdminUser,
  signToken,
  verifyToken,
  getBearerToken,
  requireAuth,
  requireAdmin
};
