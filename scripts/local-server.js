/**
 * Servidor local simple: estáticos + API serverless handlers.
 * Uso: node scripts/local-server.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local') });
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function loadHandler(rel) {
  const full = path.join(ROOT, rel);
  delete require.cache[require.resolve(full)];
  return require(full);
}

function matchApi(pathname) {
  if (pathname === '/api/health') return { file: 'api/health.js', query: {} };
  if (pathname === '/api/auth/login') return { file: 'api/auth/login.js', query: {} };
  if (pathname === '/api/auth/register') return { file: 'api/auth/register.js', query: {} };
  if (pathname === '/api/auth/me') return { file: 'api/auth/me.js', query: {} };
  if (pathname === '/api/productos') return { file: 'api/productos/index.js', query: {} };
  const prod = pathname.match(/^\/api\/productos\/(\d+)$/);
  if (prod) return { file: 'api/productos/[id].js', query: { id: prod[1] } };
  if (pathname === '/api/categorias') return { file: 'api/categorias.js', query: {} };
  if (pathname === '/api/carrito') return { file: 'api/carrito/index.js', query: {} };
  if (pathname === '/api/pedidos') return { file: 'api/pedidos/index.js', query: {} };
  if (pathname === '/api/admin/pedidos') return { file: 'api/admin/pedidos.js', query: {} };
  if (pathname === '/api/perfil') return { file: 'api/perfil.js', query: {} };
  if (pathname === '/api/sucursales') return { file: 'api/sucursales.js', query: {} };
  if (pathname === '/api/descuentos') return { file: 'api/descuentos.js', query: {} };
  if (pathname === '/api/ciudades') return { file: 'api/ciudades.js', query: {} };
  if (pathname === '/api/metodos') return { file: 'api/metodos.js', query: {} };
  return null;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const api = matchApi(url.pathname);
    if (api) {
      req.query = Object.assign({}, api.query);
      url.searchParams.forEach((v, k) => {
        req.query[k] = v;
      });
      // Preserve original url with query for handlers that parse it
      req.url = url.pathname + url.search;
      const handler = loadHandler(api.file);
      return handler(req, res);
    }

    let filePath = path.join(ROOT, decodeURIComponent(url.pathname));
    if (url.pathname === '/' || url.pathname === '') {
      filePath = path.join(ROOT, 'login.html');
    }
    if (!filePath.startsWith(ROOT)) {
      res.statusCode = 403;
      return res.end('Forbidden');
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.statusCode = 404;
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error(err);
    res.statusCode = 500;
    res.end('Internal error');
  }
});

server.listen(PORT, () => {
  console.log(`NEXUS Store local en http://localhost:${PORT}`);
  console.log('Abrí login.html o /login.html — API en /api/*');
});
