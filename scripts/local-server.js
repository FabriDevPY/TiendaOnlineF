/**
 * Servidor local: estáticos + la misma única función catch-all de Vercel.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local') });
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 3000;
const apiHandler = require('../api/[...path].js');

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

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
      req.query = { path: parts.length === 1 ? parts[0] : parts };
      url.searchParams.forEach((v, k) => {
        req.query[k] = v;
      });
      req.url = url.pathname + url.search;
      return apiHandler(req, res);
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
  console.log('API unificada: 1 función catch-all (compatible Vercel Hobby)');
});
