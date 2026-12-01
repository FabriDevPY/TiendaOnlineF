const { query } = require('../../lib/db');
const { requireAuth } = require('../../lib/auth');
const { sendJson, sendError, readJson, handleOptions } = require('../../lib/http');

function mapPedido(row) {
  return {
    id: row.numero_pedido,
    pedido_id: row.id,
    fecha: row.created_at,
    estado: row.estado,
    metodoPago: row.metodo_pago || '—',
    direccion: row.direccion_texto || row.sucursal_nombre || '—',
    envio: Number(row.costo_envio),
    subtotal: Number(row.subtotal),
    items: row.items || []
  };
}

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;

  try {
    const auth = requireAuth(req);

    if (req.method === 'GET') {
      const result = await query(
        `SELECT
           p.id,
           p.numero_pedido,
           p.created_at,
           p.costo_envio,
           p.subtotal,
           ep.nombre AS estado,
           COALESCE(
             (SELECT mp.nombre FROM pagos pg
              JOIN metodos_pago mp ON mp.id = pg.metodo_pago_id
              WHERE pg.pedido_id = p.id
              ORDER BY pg.id DESC LIMIT 1),
             '—'
           ) AS metodo_pago,
           CASE
             WHEN d.id IS NOT NULL THEN
               CONCAT(d.calle, COALESCE(' ' || d.numero, ''), ', ', ci.nombre)
             ELSE NULL
           END AS direccion_texto,
           s.nombre AS sucursal_nombre,
           COALESCE(
             (
               SELECT json_agg(json_build_object(
                 'nombre', pi.nombre_producto,
                 'cantidad', pi.cantidad,
                 'precio', pi.precio_unitario::float,
                 'img', (SELECT im.url FROM producto_imagenes im
                         WHERE im.producto_id = pi.producto_id
                         ORDER BY im.orden LIMIT 1)
               ) ORDER BY pi.producto_id)
               FROM pedido_items pi WHERE pi.pedido_id = p.id
             ),
             '[]'::json
           ) AS items
         FROM pedidos p
         JOIN estados_pedido ep ON ep.id = p.estado_id
         LEFT JOIN direcciones d ON d.id = p.direccion_id
         LEFT JOIN ciudades ci ON ci.id = d.ciudad_id
         LEFT JOIN sucursales s ON s.id = p.sucursal_id
         WHERE p.usuario_id = $1
         ORDER BY p.created_at DESC`,
        [auth.sub]
      );

      return sendJson(res, 200, { pedidos: result.rows.map(mapPedido) });
    }

    if (req.method === 'POST') {
      const body = await readJson(req);
      const metodoEnvio = String(body.metodo_envio || 'domicilio').toLowerCase();
      const metodoPago = String(body.metodo_pago || 'tarjeta').toLowerCase();
      const costoEnvio = Number(body.costo_envio || 0);
      const notas = body.notas_entrega || null;
      const items = Array.isArray(body.items) ? body.items : [];

      if (!items.length) {
        return sendJson(res, 400, { error: 'El pedido no tiene productos' });
      }

      const envioRow = await query(
        `SELECT id FROM metodos_envio WHERE nombre ILIKE $1 LIMIT 1`,
        [metodoEnvio]
      );
      const pagoRow = await query(
        `SELECT id FROM metodos_pago WHERE nombre ILIKE $1 LIMIT 1`,
        [metodoPago]
      );
      if (!envioRow.rows.length || !pagoRow.rows.length) {
        return sendJson(res, 400, { error: 'Método de envío o pago inválido' });
      }

      let direccionId = body.direccion_id ? Number(body.direccion_id) : null;
      let sucursalId = body.sucursal_id ? Number(body.sucursal_id) : null;

      // Crear dirección al vuelo si se envió en el checkout
      if (!direccionId && body.direccion && metodoEnvio === 'domicilio') {
        const dir = body.direccion;
        const ciudadNombre = dir.ciudad || 'Asunción';
        let ciudad = await query(`SELECT id FROM ciudades WHERE nombre ILIKE $1`, [ciudadNombre]);
        if (!ciudad.rows.length) {
          ciudad = await query(
            `INSERT INTO ciudades (nombre) VALUES ($1) RETURNING id`,
            [ciudadNombre]
          );
        }
        const insertedDir = await query(
          `INSERT INTO direcciones (usuario_id, ciudad_id, calle, numero, referencia, es_predeterminada)
           VALUES ($1, $2, $3, $4, $5, true)
           RETURNING id`,
          [
            auth.sub,
            ciudad.rows[0].id,
            dir.calle || dir.direccion || 'Sin calle',
            dir.numero || null,
            dir.referencia || null
          ]
        );
        direccionId = insertedDir.rows[0].id;
      }

      if (!sucursalId && metodoEnvio === 'sucursal' && body.sucursal_nombre) {
        const suc = await query(
          `SELECT id FROM sucursales WHERE nombre ILIKE $1 LIMIT 1`,
          [`%${body.sucursal_nombre}%`]
        );
        if (suc.rows.length) sucursalId = suc.rows[0].id;
      }

      let subtotal = 0;
      const resolvedItems = [];
      for (const item of items) {
        const productoId = Number(item.producto_id || item.id);
        const cantidad = Math.max(1, Number(item.cantidad) || 1);
        const prod = await query(
          `SELECT id, nombre, precio::float AS precio, stock
           FROM productos WHERE id = $1 AND activo = true`,
          [productoId]
        );
        if (!prod.rows.length) {
          return sendJson(res, 400, { error: `Producto ${productoId} no disponible` });
        }
        if (prod.rows[0].stock < cantidad) {
          return sendJson(res, 400, {
            error: `Stock insuficiente para ${prod.rows[0].nombre}`
          });
        }
        subtotal += prod.rows[0].precio * cantidad;
        resolvedItems.push({
          producto_id: prod.rows[0].id,
          nombre: prod.rows[0].nombre,
          precio: prod.rows[0].precio,
          cantidad
        });
      }

      let codigoDescuentoId = null;
      if (body.codigo_descuento) {
        const code = await query(
          `SELECT id, valor, usos_maximos, usos_actuales, fecha_vencimiento
           FROM codigos_descuento
           WHERE codigo ILIKE $1`,
          [String(body.codigo_descuento).trim()]
        );
        if (code.rows.length) {
          const c = code.rows[0];
          if (!c.fecha_vencimiento || new Date(c.fecha_vencimiento) >= new Date()) {
            if (!c.usos_maximos || c.usos_actuales < c.usos_maximos) {
              codigoDescuentoId = c.id;
              subtotal = Math.max(0, Math.round(subtotal * (1 - Number(c.valor) / 100)));
              await query(
                `UPDATE codigos_descuento SET usos_actuales = usos_actuales + 1 WHERE id = $1`,
                [c.id]
              );
            }
          }
        }
      }

      const numero = `TO-${Date.now().toString().slice(-8)}`;
      let estadoInicial = await query(
        `SELECT id FROM estados_pedido WHERE nombre = 'pendiente' LIMIT 1`
      );
      if (!estadoInicial.rows.length) {
        estadoInicial = await query(
          `SELECT id FROM estados_pedido WHERE nombre = 'preparando' LIMIT 1`
        );
      }

      const pedido = await query(
        `INSERT INTO pedidos (
           numero_pedido, usuario_id, direccion_id, sucursal_id,
           metodo_envio_id, estado_id, codigo_descuento_id,
           costo_envio, subtotal, notas_entrega
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id, numero_pedido, created_at, costo_envio, subtotal`,
        [
          numero,
          auth.sub,
          direccionId,
          sucursalId,
          envioRow.rows[0].id,
          estadoInicial.rows[0].id,
          codigoDescuentoId,
          costoEnvio,
          subtotal,
          notas
        ]
      );

      for (const item of resolvedItems) {
        await query(
          `INSERT INTO pedido_items (pedido_id, producto_id, nombre_producto, precio_unitario, cantidad)
           VALUES ($1,$2,$3,$4,$5)`,
          [pedido.rows[0].id, item.producto_id, item.nombre, item.precio, item.cantidad]
        );
        await query(
          `UPDATE productos SET stock = GREATEST(stock - $2, 0) WHERE id = $1`,
          [item.producto_id, item.cantidad]
        );
      }

      const estadoPago = await query(
        `SELECT id FROM estados_pago WHERE nombre = 'aprobado' LIMIT 1`
      );
      await query(
        `INSERT INTO pagos (pedido_id, metodo_pago_id, estado_pago_id, monto, procesado_en, referencia_pasarela)
         VALUES ($1,$2,$3,$4, now(), $5)`,
        [
          pedido.rows[0].id,
          pagoRow.rows[0].id,
          estadoPago.rows[0].id,
          subtotal + costoEnvio,
          body.referencia || null
        ]
      );

      // Vaciar carrito del usuario
      const cart = await query(
        `SELECT id FROM carritos WHERE usuario_id = $1 ORDER BY id DESC LIMIT 1`,
        [auth.sub]
      );
      if (cart.rows.length) {
        await query(`DELETE FROM carrito_items WHERE carrito_id = $1`, [cart.rows[0].id]);
      }

      return sendJson(res, 201, {
        pedido: {
          id: pedido.rows[0].numero_pedido,
          pedido_id: pedido.rows[0].id,
          fecha: pedido.rows[0].created_at,
          subtotal: Number(pedido.rows[0].subtotal),
          envio: Number(pedido.rows[0].costo_envio),
          total: Number(pedido.rows[0].subtotal) + Number(pedido.rows[0].costo_envio),
          estado: 'pendiente',
          items: resolvedItems
        }
      });
    }

    return sendJson(res, 405, { error: 'Método no permitido' });
  } catch (err) {
    sendError(res, err);
  }
};
