const { query } = require('../lib/db');
const { sendJson, sendError, handleOptions } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const result = await query(
      `SELECT c.id, c.nombre, c.slug, COUNT(p.id)::int AS productos
       FROM categorias c
       LEFT JOIN productos p ON p.categoria_id = c.id AND p.activo = true
       GROUP BY c.id
       ORDER BY c.id`
    );
    sendJson(res, 200, { categorias: result.rows });
  } catch (err) {
    sendError(res, err);
  }
};
