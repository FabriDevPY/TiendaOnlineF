const { query } = require('../../lib/db');
const { requireAdmin } = require('../../lib/auth');
const { sendJson, sendError, readJson, handleOptions } = require('../../lib/http');

const ALLOWED = new Set(['pendiente', 'enviado']);

function mapPedido(row) {
  return {
    id: row.numero_pedido,
    pedido_id: row.id,
    fecha: row.created_at,
    estado: row.estado,
    usuario_id: row.usuario_id,
    cliente: row.cliente,
    metodoPago: row.metodo_pago || '—',
    direccion: row.direccion_texto || row.sucursal_nombre || '—',
    envio: Number(row.costo_envio),
    subtotal: Number(row.subtotal),
    notas_entrega: row.notas_entrega,
    items: row.items || []
  };
}

const PEDIDO_SELECT = `
  SELECT
    p.id,
    p.numero_pedido,
    p.created_at,
    p.costo_envio,
    p.subtotal,
    p.usuario_id,
    p.notas_entrega,
    u.nombre_completo AS cliente,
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
  JOIN usuarios u ON u.id = p.usuario_id
  LEFT JOIN direcciones d ON d.id = p.direccion_id
  LEFT JOIN ciudades ci ON ci.id = d.ciudad_id
  LEFT JOIN sucursales s ON s.id = p.sucursal_id
`;

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;

  try {
    requireAdmin(req);

    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      const estado = (url.searchParams.get('estado') || 'pendiente').toLowerCase();

      let result;
      if (estado === 'todos') {
        result = await query(`${PEDIDO_SELECT} ORDER BY p.created_at DESC`);
      } else if (ALLOWED.has(estado) || estado === 'preparando' || estado === 'camino') {
        // pendiente incluye también "preparando" legacy; enviado incluye "camino"
        const nombres =
          estado === 'pendiente' || estado === 'preparando'
            ? ['pendiente', 'preparando']
            : estado === 'enviado' || estado === 'camino'
              ? ['enviado', 'camino']
              : [estado];
        result = await query(
          `${PEDIDO_SELECT}
           WHERE ep.nombre = ANY($1::text[])
           ORDER BY p.created_at DESC`,
          [nombres]
        );
      } else {
        return sendJson(res, 400, { error: 'Estado inválido. Usá pendiente, enviado o todos.' });
      }

      return sendJson(res, 200, { pedidos: result.rows.map(mapPedido) });
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const body = await readJson(req);
      const pedidoId = Number(body.pedido_id || body.id);
      const nuevoEstado = String(body.estado || '').toLowerCase().trim();

      if (!pedidoId || !ALLOWED.has(nuevoEstado)) {
        return sendJson(res, 400, {
          error: 'pedido_id y estado (pendiente|enviado) son obligatorios'
        });
      }

      const estadoRow = await query(
        `SELECT id FROM estados_pedido WHERE nombre = $1 LIMIT 1`,
        [nuevoEstado]
      );
      if (!estadoRow.rows.length) {
        return sendJson(res, 500, { error: `Estado ${nuevoEstado} no existe en la BD` });
      }

      const updated = await query(
        `UPDATE pedidos SET estado_id = $1 WHERE id = $2 RETURNING id`,
        [estadoRow.rows[0].id, pedidoId]
      );
      if (!updated.rows.length) {
        return sendJson(res, 404, { error: 'Pedido no encontrado' });
      }

      const full = await query(`${PEDIDO_SELECT} WHERE p.id = $1`, [pedidoId]);
      return sendJson(res, 200, { pedido: mapPedido(full.rows[0]) });
    }

    return sendJson(res, 405, { error: 'Método no permitido' });
  } catch (err) {
    sendError(res, err);
  }
};
