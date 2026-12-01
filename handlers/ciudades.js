const { query } = require('../lib/db');
const { sendJson, sendError, handleOptions } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const ciudades = await query(`SELECT id, nombre FROM ciudades ORDER BY nombre`);
    const barrios = await query(
      `SELECT id, ciudad_id, nombre FROM barrios ORDER BY nombre`
    );
    sendJson(res, 200, { ciudades: ciudades.rows, barrios: barrios.rows });
  } catch (err) {
    sendError(res, err);
  }
};
