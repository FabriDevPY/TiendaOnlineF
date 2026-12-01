require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local') });
const { query } = require('../lib/db');
const bcrypt = require('bcryptjs');
const { signToken, comparePassword } = require('../lib/auth');

(async () => {
  console.log('1) Health DB...');
  const health = await query('SELECT current_database() AS db, COUNT(*)::int AS productos FROM productos');
  console.log(health.rows[0]);

  console.log('2) Login demo user...');
  const user = await query(`SELECT * FROM usuarios WHERE correo = '1'`);
  if (!user.rows.length) throw new Error('Usuario demo no encontrado');
  const ok = await comparePassword('1', user.rows[0].password);
  console.log('password ok:', ok, 'token sample:', signToken(user.rows[0]).slice(0, 24) + '...');

  console.log('3) Productos zapatos...');
  const productos = await query(
    `SELECT p.id, p.nombre, c.nombre AS categoria FROM productos p JOIN categorias c ON c.id = p.categoria_id ORDER BY p.id`
  );
  console.table(productos.rows);

  console.log('4) Sucursales...');
  const suc = await query('SELECT id, nombre FROM sucursales');
  console.table(suc.rows);

  console.log('Smoke test OK');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
