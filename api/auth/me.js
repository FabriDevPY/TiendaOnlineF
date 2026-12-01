const { query } = require('../../lib/db');
const { requireAuth, isAdminUser } = require('../../lib/auth');
const { sendJson, sendError, handleOptions } = require('../../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const auth = requireAuth(req);
    const result = await query(
      `SELECT u.id, u.rol_id, u.nombre_completo, u.correo, u.telefono, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1`,
      [auth.sub]
    );
    if (!result.rows.length) {
      return sendJson(res, 404, { error: 'Usuario no encontrado' });
    }
    const user = result.rows[0];
    sendJson(res, 200, { user: { ...user, isAdmin: isAdminUser(user) } });
  } catch (err) {
    sendError(res, err);
  }
};
