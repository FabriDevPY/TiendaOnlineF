const { query } = require('../../lib/db');
const { requireAdmin } = require('../../lib/auth');
const { sendJson, sendError, readJson, handleOptions } = require('../../lib/http');

function mapProducto(row) {
  return {
    ...row,
    stock_bajo: row.stock > 0 && row.stock <= 5,
    descuento_pct:
      row.precio_antes && row.precio_antes > row.precio
        ? Math.round((1 - row.precio / row.precio_antes) * 100)
        : null,
    imagen: Array.isArray(row.imagenes) && row.imagenes.length ? row.imagenes[0] : null
  };
}

const PRODUCT_SELECT = `
  SELECT
    p.id,
    p.nombre,
    p.descripcion,
    p.precio::float AS precio,
    p.precio_antes::float AS precio_antes,
    p.stock,
    p.activo,
    c.id AS categoria_id,
    c.nombre AS categoria,
    c.slug AS categoria_slug,
    COALESCE(
      (SELECT json_agg(pi.url ORDER BY pi.orden)
       FROM producto_imagenes pi WHERE pi.producto_id = p.id),
      '[]'::json
    ) AS imagenes,
    COALESCE(
      (SELECT json_agg(json_build_object('nombre', e.nombre, 'valor', pe.valor) ORDER BY e.id)
       FROM producto_especificaciones pe
       JOIN especificaciones e ON e.id = pe.especificacion_id
       WHERE pe.producto_id = p.id),
      '[]'::json
    ) AS especificaciones,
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
`;

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;

  try {
    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      const categoria = url.searchParams.get('categoria');
      const q = url.searchParams.get('q');
      const ofertas = url.searchParams.get('ofertas') === '1';
      const todos = url.searchParams.get('todos') === '1';

      const params = [];
      const where = [];
      if (!todos) where.push('p.activo = true');

      if (categoria && categoria.toLowerCase() !== 'todos') {
        params.push(categoria);
        where.push(`c.nombre ILIKE $${params.length}`);
      }
      if (q) {
        params.push(`%${q}%`);
        where.push(`(p.nombre ILIKE $${params.length} OR p.descripcion ILIKE $${params.length})`);
      }
      if (ofertas) {
        where.push('p.precio_antes IS NOT NULL AND p.precio_antes > p.precio');
      }

      const result = await query(
        `${PRODUCT_SELECT}
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY p.id`,
        params
      );

      return sendJson(res, 200, { productos: result.rows.map(mapProducto) });
    }

    if (req.method === 'POST') {
      requireAdmin(req);
      const body = await readJson(req);

      const nombre = String(body.nombre || '').trim();
      const descripcion = body.descripcion != null ? String(body.descripcion).trim() : null;
      const categoriaId = Number(body.categoria_id);
      const precio = Number(body.precio);
      const precioAntes =
        body.precio_antes === '' || body.precio_antes == null
          ? null
          : Number(body.precio_antes);
      const stock = body.stock == null || body.stock === '' ? 0 : Number(body.stock);
      const activo = body.activo === false || body.activo === 'false' ? false : true;

      if (!nombre || !categoriaId || Number.isNaN(precio)) {
        return sendJson(res, 400, {
          error: 'nombre, categoria_id y precio son obligatorios'
        });
      }

      const cat = await query(`SELECT id FROM categorias WHERE id = $1`, [categoriaId]);
      if (!cat.rows.length) {
        return sendJson(res, 400, { error: 'Categoría inválida' });
      }

      const inserted = await query(
        `INSERT INTO productos (categoria_id, nombre, descripcion, precio, precio_antes, stock, activo)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [categoriaId, nombre, descripcion, precio, precioAntes, stock, activo]
      );
      const productoId = inserted.rows[0].id;

      // Imágenes: string, array de urls, o campo imagen
      let imagenes = [];
      if (Array.isArray(body.imagenes)) imagenes = body.imagenes;
      else if (body.imagen) imagenes = [body.imagen];
      else if (body.url) imagenes = [body.url];
      imagenes = imagenes.map((u) => String(u || '').trim()).filter(Boolean);

      for (let i = 0; i < imagenes.length; i++) {
        await query(
          `INSERT INTO producto_imagenes (producto_id, url, orden) VALUES ($1, $2, $3)`,
          [productoId, imagenes[i], i + 1]
        );
      }

      // Especificaciones: [{nombre, valor}] o [[nombre, valor]]
      const specs = Array.isArray(body.especificaciones)
        ? body.especificaciones
        : Array.isArray(body.specs)
          ? body.specs
          : [];

      for (const spec of specs) {
        const nombreSpec = Array.isArray(spec)
          ? String(spec[0] || '').trim()
          : String(spec.nombre || '').trim();
        const valor = Array.isArray(spec)
          ? String(spec[1] || '').trim()
          : String(spec.valor || '').trim();
        if (!nombreSpec || !valor) continue;

        let specRow = await query(
          `SELECT id FROM especificaciones WHERE nombre ILIKE $1 LIMIT 1`,
          [nombreSpec]
        );
        if (!specRow.rows.length) {
          specRow = await query(
            `INSERT INTO especificaciones (nombre) VALUES ($1) RETURNING id`,
            [nombreSpec]
          );
        }
        await query(
          `INSERT INTO producto_especificaciones (producto_id, especificacion_id, valor)
           VALUES ($1, $2, $3)
           ON CONFLICT (producto_id, especificacion_id) DO UPDATE SET valor = EXCLUDED.valor`,
          [productoId, specRow.rows[0].id, valor]
        );
      }

      const full = await query(`${PRODUCT_SELECT} WHERE p.id = $1`, [productoId]);
      return sendJson(res, 201, { producto: mapProducto(full.rows[0]) });
    }

    return sendJson(res, 405, { error: 'Método no permitido' });
  } catch (err) {
    sendError(res, err);
  }
};
