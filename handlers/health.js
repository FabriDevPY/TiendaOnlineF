const { query } = require('../lib/db');
const { sendJson, sendError, handleOptions } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  try {
    const result = await query('SELECT NOW() AS now, current_database() AS db');
    sendJson(res, 200, { ok: true, database: result.rows[0] });
  } catch (err) {
    sendError(res, err);
  }
};
