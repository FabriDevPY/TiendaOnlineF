const { query } = require('../lib/db');
const { sendJson, sendError, handleOptions } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const url = new URL(req.url, 'http://localhost');
    const codigo = String(url.searchParams.get('codigo') || '').trim();
    if (!codigo) return sendJson(res, 400, { error: 'Código requerido' });

    const result = await query(
      `SELECT cd.id, cd.codigo, cd.valor::float AS valor, td.nombre AS tipo,
              cd.fecha_inicio, cd.fecha_vencimiento, cd.usos_maximos, cd.usos_actuales
       FROM codigos_descuento cd
       JOIN tipos_descuento td ON td.id = cd.tipo_descuento_id
       WHERE cd.codigo ILIKE $1`,
      [codigo]
    );

    if (!result.rows.length) {
      return sendJson(res, 404, { error: 'Código no válido' });
    }

    const c = result.rows[0];
    if (c.fecha_vencimiento && new Date(c.fecha_vencimiento) < new Date()) {
      return sendJson(res, 400, { error: 'El código está vencido' });
    }
    if (c.usos_maximos != null && c.usos_actuales >= c.usos_maximos) {
      return sendJson(res, 400, { error: 'El código ya alcanzó el máximo de usos' });
    }

    sendJson(res, 200, { descuento: c });
  } catch (err) {
    sendError(res, err);
  }
};
