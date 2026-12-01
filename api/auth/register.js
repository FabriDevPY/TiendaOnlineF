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
    const nombre = String(body.nombre_completo || '').trim();
    const correo = String(body.correo || '').trim().toLowerCase();
    const telefono = body.telefono ? String(body.telefono).trim() : null;

    if (!nombre || !correo) {
      return sendJson(res, 400, { error: 'Nombre y correo son obligatorios' });
    }

    const exists = await query('SELECT id FROM usuarios WHERE correo = $1', [correo]);
    if (exists.rows.length) {
      return sendJson(res, 409, { error: 'Ya existe una cuenta con ese correo' });
    }

    // Password temporal; luego se iguala al id generado
    const inserted = await query(
      `INSERT INTO usuarios (rol_id, nombre_completo, correo, password, telefono)
       VALUES (1, $1, $2, 'temp', $3)
       RETURNING id, rol_id, nombre_completo, correo, telefono`,
      [nombre, correo, telefono]
    );

    const user = inserted.rows[0];
    await query(`UPDATE usuarios SET password = id::text WHERE id = $1`, [user.id]);

    const token = signToken(user);
    sendJson(res, 201, {
      token,
      user: { ...user, rol: 'cliente', isAdmin: isAdminUser(user) },
      hint: `Tu usuario es ${user.id} y tu contraseña es ${user.id}`
    });
  } catch (err) {
    sendError(res, err);
  }
};
