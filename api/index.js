/**
 * Única Serverless Function del proyecto (Vercel Hobby: máx. 12).
 *
 * vercel.json reescribe /api/:path* → /api?path=:path*
 * para que TODAS las URLs públicas (/api/auth/login, /api/productos/1, …)
 * entren por este archivo sin crear una función por endpoint.
 */
const { sendJson, handleOptions } = require('../lib/http');

function resolvePath(req) {
  // 1) path inyectado por rewrite: /api?path=auth/login
  if (req.query && req.query.path != null && String(req.query.path).length > 0) {
    return []
      .concat(req.query.path)
      .join('/')
      .replace(/^\/+|\/+$/g, '');
  }

  // 2) Cabeceras / URL original (Vercel a veces conserva el path real)
  const candidates = [
    req.headers['x-forwarded-uri'],
    req.headers['x-invoke-path'],
    req.headers['x-vercel-forwarded-path'],
    req.url
  ].filter(Boolean);

  for (const raw of candidates) {
    try {
      const pathname = String(raw).startsWith('http')
        ? new URL(raw).pathname
        : String(raw).split('?')[0];
      let p = pathname.replace(/^\/api\/?/, '');
      if (!p || p === 'index' || p === 'index.js') continue;
      return p.replace(/^\/+|\/+$/g, '');
    } catch (_) {}
  }

  return '';
}

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;

  if (!req.query) req.query = {};
  try {
    const url = new URL(req.url, 'http://localhost');
    url.searchParams.forEach((v, k) => {
      if (k !== 'path' && req.query[k] == null) req.query[k] = v;
    });
  } catch (_) {}

  const routePath = resolvePath(req);
  const parts = routePath.split('/').filter(Boolean);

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
    return sendJson(res, 404, {
      error: 'Ruta no encontrada: /api/' + (key || ''),
      hint: 'Gateway único api/index.js'
    });
  }

  return require(mod)(req, res);
};
