const { query } = require('../lib/db');
const { sendJson, sendError, handleOptions } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const [envio, pago] = await Promise.all([
      query(`SELECT id, nombre FROM metodos_envio ORDER BY id`),
      query(`SELECT id, nombre FROM metodos_pago ORDER BY id`)
    ]);
    sendJson(res, 200, {
      metodos_envio: envio.rows,
      metodos_pago: pago.rows
    });
  } catch (err) {
    sendError(res, err);
  }
};
