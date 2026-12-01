const { query } = require('../../lib/db');
const { requireAuth } = require('../../lib/auth');
const { sendJson, sendError, readJson, handleOptions } = require('../../lib/http');

async function getOrCreateCart(usuarioId) {
  const existing = await query(
    `SELECT id FROM carritos WHERE usuario_id = $1 ORDER BY id DESC LIMIT 1`,
    [usuarioId]
  );
  if (existing.rows.length) return existing.rows[0].id;
  const created = await query(
    `INSERT INTO carritos (usuario_id) VALUES ($1) RETURNING id`,
    [usuarioId]
  );
  return created.rows[0].id;
}

async function fetchCart(usuarioId) {
  const carritoId = await getOrCreateCart(usuarioId);
  const items = await query(
    `SELECT
       ci.producto_id AS id,
       ci.cantidad,
       p.nombre,
       p.precio::float AS precio,
       p.stock,
       c.nombre AS categoria,
       (SELECT pi.url FROM producto_imagenes pi
        WHERE pi.producto_id = p.id ORDER BY pi.orden LIMIT 1) AS imagen
     FROM carrito_items ci
     JOIN productos p ON p.id = ci.producto_id
     JOIN categorias c ON c.id = p.categoria_id
     WHERE ci.carrito_id = $1
     ORDER BY p.nombre`,
    [carritoId]
  );
  return { carrito_id: carritoId, items: items.rows };
}

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;

  try {
    const auth = requireAuth(req);

    if (req.method === 'GET') {
      const cart = await fetchCart(auth.sub);
      return sendJson(res, 200, cart);
    }

    if (req.method === 'POST') {
      const body = await readJson(req);
      const productoId = Number(body.producto_id);
      const cantidad = Math.max(1, Number(body.cantidad) || 1);
      if (!productoId) return sendJson(res, 400, { error: 'producto_id requerido' });

      const product = await query(
        `SELECT id, stock FROM productos WHERE id = $1 AND activo = true`,
        [productoId]
      );
      if (!product.rows.length) return sendJson(res, 404, { error: 'Producto no encontrado' });

      const carritoId = await getOrCreateCart(auth.sub);
      await query(
        `INSERT INTO carrito_items (carrito_id, producto_id, cantidad)
         VALUES ($1, $2, $3)
         ON CONFLICT (carrito_id, producto_id)
         DO UPDATE SET cantidad = carrito_items.cantidad + EXCLUDED.cantidad`,
        [carritoId, productoId, cantidad]
      );

      const cart = await fetchCart(auth.sub);
      return sendJson(res, 200, cart);
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const body = await readJson(req);
      const productoId = Number(body.producto_id);
      const cantidad = Number(body.cantidad);
      if (!productoId || Number.isNaN(cantidad)) {
        return sendJson(res, 400, { error: 'producto_id y cantidad requeridos' });
      }

      const carritoId = await getOrCreateCart(auth.sub);
      if (cantidad <= 0) {
        await query(
          `DELETE FROM carrito_items WHERE carrito_id = $1 AND producto_id = $2`,
          [carritoId, productoId]
        );
      } else {
        await query(
          `UPDATE carrito_items SET cantidad = $3
           WHERE carrito_id = $1 AND producto_id = $2`,
          [carritoId, productoId, cantidad]
        );
      }
      return sendJson(res, 200, await fetchCart(auth.sub));
    }

    if (req.method === 'DELETE') {
      const url = new URL(req.url, 'http://localhost');
      const productoId = Number(url.searchParams.get('producto_id'));
      const carritoId = await getOrCreateCart(auth.sub);

      if (productoId) {
        await query(
          `DELETE FROM carrito_items WHERE carrito_id = $1 AND producto_id = $2`,
          [carritoId, productoId]
        );
      } else {
        await query(`DELETE FROM carrito_items WHERE carrito_id = $1`, [carritoId]);
      }
      return sendJson(res, 200, await fetchCart(auth.sub));
    }

    return sendJson(res, 405, { error: 'Método no permitido' });
  } catch (err) {
    sendError(res, err);
  }
};
