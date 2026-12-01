/**
 * Actualiza passwords a texto plano = id, y asegura estados pendiente/enviado.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local') });
const { Client } = require('pg');

(async () => {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  await client.query(`UPDATE usuarios SET password = id::text`);
  await client.query(`UPDATE usuarios SET rol_id = 2 WHERE id = 1`);
  await client.query(`UPDATE usuarios SET rol_id = 1 WHERE id <> 1 AND rol_id = 2`);

  await client.query(`
    INSERT INTO estados_pedido (nombre) VALUES ('pendiente')
    ON CONFLICT (nombre) DO NOTHING
  `);
  await client.query(`
    INSERT INTO estados_pedido (nombre) VALUES ('enviado')
    ON CONFLICT (nombre) DO NOTHING
  `);

  // Pedidos que estaban "preparando" pasan a "pendiente" para el flujo admin
  await client.query(`
    UPDATE pedidos
    SET estado_id = (SELECT id FROM estados_pedido WHERE nombre = 'pendiente')
    WHERE estado_id = (SELECT id FROM estados_pedido WHERE nombre = 'preparando')
  `);

  const users = await client.query(
    `SELECT id, nombre_completo, correo, password, rol_id FROM usuarios ORDER BY id`
  );
  console.table(users.rows);

  const estados = await client.query(`SELECT id, nombre FROM estados_pedido ORDER BY id`);
  console.table(estados.rows);

  await client.end();
  console.log('Passwords y estados actualizados en Neon.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
