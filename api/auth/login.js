const { query } = require('../../lib/db');
const { signToken, isAdminUser } = require('../../lib/auth');
const { sendJson, sendError, readJson, handleOptions } = require('../../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido' });
  }

  try {
    const body = await readJson(req);
    const userId = Number(body.usuario || body.id || body.correo || '');
    const password = String(body.password || '').trim();

    if (!userId || !password) {
      return sendJson(res, 400, { error: 'Usuario (id) y contraseña son obligatorios' });
    }

    const result = await query(
      `SELECT u.id, u.rol_id, u.nombre_completo, u.correo, u.password, u.telefono, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1
       LIMIT 1`,
      [userId]
    );

    if (!result.rows.length) {
      return sendJson(res, 401, { error: 'El usuario ingresado no existe' });
    }

    const user = result.rows[0];
    // Validación simple: password en texto plano igual al id (o al valor guardado)
    if (String(user.password) !== password) {
      return sendJson(res, 401, { error: 'Contraseña incorrecta' });
    }

    const token = signToken(user);
    sendJson(res, 200, {
      token,
      user: {
        id: user.id,
        nombre_completo: user.nombre_completo,
        correo: user.correo,
        telefono: user.telefono,
        rol: user.rol,
        rol_id: user.rol_id,
        isAdmin: isAdminUser(user)
      }
    });
  } catch (err) {
    sendError(res, err);
  }
};
