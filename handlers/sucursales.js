const { query } = require('../lib/db');
const { sendJson, sendError, handleOptions } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const result = await query(
      `SELECT
         s.id,
         s.nombre,
         s.direccion,
         s.telefono,
         s.latitud::float AS latitud,
         s.longitud::float AS longitud,
         c.nombre AS ciudad,
         COALESCE(
           (
             SELECT json_agg(json_build_object(
               'dia_semana', h.dia_semana,
               'hora_apertura', h.hora_apertura,
               'hora_cierre', h.hora_cierre
             ) ORDER BY h.dia_semana)
             FROM sucursal_horarios h WHERE h.sucursal_id = s.id
           ),
           '[]'::json
         ) AS horarios
       FROM sucursales s
       JOIN ciudades c ON c.id = s.ciudad_id
       ORDER BY s.id`
    );

    sendJson(res, 200, { sucursales: result.rows });
  } catch (err) {
    sendError(res, err);
  }
};
