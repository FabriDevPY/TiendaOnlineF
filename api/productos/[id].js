const { query } = require('../../lib/db');
const { sendJson, sendError, handleOptions } = require('../../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const id = Number(req.query.id);
    if (!id) return sendJson(res, 400, { error: 'ID inválido' });

    const result = await query(
      `SELECT
         p.id,
         p.nombre,
         p.descripcion,
         p.precio::float AS precio,
         p.precio_antes::float AS precio_antes,
         p.stock,
         c.id AS categoria_id,
         c.nombre AS categoria,
         c.slug AS categoria_slug,
         COALESCE(
           (SELECT json_agg(pi.url ORDER BY pi.orden)
            FROM producto_imagenes pi WHERE pi.producto_id = p.id),
           '[]'::json
         ) AS imagenes,
         COALESCE(
           (SELECT ROUND(AVG(r.calificacion)::numeric, 1)
            FROM reseñas r WHERE r.producto_id = p.id),
           4.5
         )::float AS rating,
         COALESCE(
           (SELECT COUNT(*) FROM reseñas r WHERE r.producto_id = p.id),
           0
         )::int AS resenas
       FROM productos p
       JOIN categorias c ON c.id = p.categoria_id
       WHERE p.id = $1 AND p.activo = true`,
      [id]
    );

    if (!result.rows.length) {
      return sendJson(res, 404, { error: 'Producto no encontrado' });
    }

    const specs = await query(
      `SELECT e.nombre, pe.valor
       FROM producto_especificaciones pe
       JOIN especificaciones e ON e.id = pe.especificacion_id
       WHERE pe.producto_id = $1
       ORDER BY e.id`,
      [id]
    );

    const relacionados = await query(
      `SELECT p.id, p.nombre, p.precio::float AS precio, p.precio_antes::float AS precio_antes,
              c.nombre AS categoria,
              (SELECT pi.url FROM producto_imagenes pi
               WHERE pi.producto_id = p.id ORDER BY pi.orden LIMIT 1) AS imagen
       FROM productos p
       JOIN categorias c ON c.id = p.categoria_id
       WHERE p.activo = true AND p.categoria_id = $1 AND p.id <> $2
       ORDER BY p.id
       LIMIT 4`,
      [result.rows[0].categoria_id, id]
    );

    const producto = result.rows[0];
    sendJson(res, 200, {
      producto: {
        ...producto,
        stock_bajo: producto.stock > 0 && producto.stock <= 5,
        descuento_pct:
          producto.precio_antes && producto.precio_antes > producto.precio
            ? Math.round((1 - producto.precio / producto.precio_antes) * 100)
            : null,
        specs: specs.rows.map((s) => [s.nombre, s.valor]),
        relacionados: relacionados.rows
      }
    });
  } catch (err) {
    sendError(res, err);
  }
};
