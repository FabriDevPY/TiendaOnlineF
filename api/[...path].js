/**
 * Única Serverless Function para Vercel Hobby.
 * Enruta /api/* hacia handlers/ sin cambiar URLs del frontend.
 */
const { sendJson, handleOptions } = require('../lib/http');

function getPathParts(req) {
  // Vercel catch-all: query.path es string o array
  if (req.query && req.query.path != null) {
    return [].concat(req.query.path).filter(Boolean);
  }
  // Fallback local / URL completa
  try {
    const url = new URL(req.url, 'http://localhost');
    return url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  } catch {
    return [];
  }
}

function ensureQuery(req) {
  if (!req.query) req.query = {};
  try {
    const url = new URL(req.url, 'http://localhost');
    url.searchParams.forEach((v, k) => {
      if (req.query[k] == null) req.query[k] = v;
    });
  } catch (_) {}
}

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;

  const parts = getPathParts(req);
  ensureQuery(req);

  // /api/productos/:id
  if (parts[0] === 'productos' && parts[1] && /^\d+$/.test(parts[1])) {
    req.query.id = parts[1];
    return require('../handlers/productos-id')(req, res);
  }

  const key = parts.join('/');

  const routes = {
    '': '../handlers/health',
    health: '../handlers/health',
    'auth/login': '../handlers/auth-login',
    'auth/register': '../handlers/auth-register',
    'auth/me': '../handlers/auth-me',
    productos: '../handlers/productos',
    categorias: '../handlers/categorias',
    carrito: '../handlers/carrito',
    pedidos: '../handlers/pedidos',
    'admin/pedidos': '../handlers/admin-pedidos',
    perfil: '../handlers/perfil',
    sucursales: '../handlers/sucursales',
    descuentos: '../handlers/descuentos',
    ciudades: '../handlers/ciudades',
    metodos: '../handlers/metodos'
  };

  const mod = routes[key];
  if (!mod) {
    return sendJson(res, 404, { error: 'Ruta no encontrada: /api/' + key });
  }

  return require(mod)(req, res);
};
