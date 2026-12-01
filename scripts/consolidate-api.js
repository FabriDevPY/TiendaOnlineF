const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const map = [
  ['api/health.js', 'handlers/health.js'],
  ['api/categorias.js', 'handlers/categorias.js'],
  ['api/ciudades.js', 'handlers/ciudades.js'],
  ['api/descuentos.js', 'handlers/descuentos.js'],
  ['api/metodos.js', 'handlers/metodos.js'],
  ['api/perfil.js', 'handlers/perfil.js'],
  ['api/sucursales.js', 'handlers/sucursales.js'],
  ['api/admin/pedidos.js', 'handlers/admin-pedidos.js'],
  ['api/auth/login.js', 'handlers/auth-login.js'],
  ['api/auth/me.js', 'handlers/auth-me.js'],
  ['api/auth/register.js', 'handlers/auth-register.js'],
  ['api/carrito/index.js', 'handlers/carrito.js'],
  ['api/pedidos/index.js', 'handlers/pedidos.js'],
  ['api/productos/index.js', 'handlers/productos.js'],
  ['api/productos/[id].js', 'handlers/productos-id.js']
];

fs.mkdirSync(path.join(root, 'handlers'), { recursive: true });

for (const [srcRel, destRel] of map) {
  const src = path.join(root, srcRel);
  const dest = path.join(root, destRel);
  let code = fs.readFileSync(src, 'utf8');
  code = code.replace(/require\('\.\.\/\.\.\/lib\//g, "require('../lib/");
  code = code.replace(/require\('\.\.\/lib\//g, "require('../lib/");
  fs.writeFileSync(dest, code);
  console.log('OK', destRel);
}

console.log('Handlers consolidados.');
