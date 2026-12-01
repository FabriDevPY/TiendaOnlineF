const { query } = require('../lib/db');
const { requireAuth, isAdminUser } = require('../lib/auth');
const { sendJson, sendError, readJson, handleOptions } = require('../lib/http');

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return;

  try {
    const auth = requireAuth(req);

    if (req.method === 'GET') {
      const user = await query(
        `SELECT id, nombre_completo, correo, telefono, rol_id, created_at
         FROM usuarios WHERE id = $1`,
        [auth.sub]
      );
      if (!user.rows.length) return sendJson(res, 404, { error: 'Usuario no encontrado' });

      const direcciones = await query(
        `SELECT d.id, d.calle, d.numero, d.referencia, d.es_predeterminada,
                d.ciudad_id, c.nombre AS ciudad, d.barrio_id, b.nombre AS barrio
         FROM direcciones d
         JOIN ciudades c ON c.id = d.ciudad_id
         LEFT JOIN barrios b ON b.id = d.barrio_id
         WHERE d.usuario_id = $1
         ORDER BY d.es_predeterminada DESC, d.id DESC`,
        [auth.sub]
      );

      const u = user.rows[0];
      return sendJson(res, 200, {
        user: { ...u, isAdmin: isAdminUser(u) },
        direcciones: direcciones.rows
      });
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const body = await readJson(req);
      const nombre = body.nombre_completo != null ? String(body.nombre_completo).trim() : null;
      const telefono = body.telefono != null ? String(body.telefono).trim() : null;
      const correo = body.correo != null ? String(body.correo).trim().toLowerCase() : null;

      if (correo) {
        const clash = await query(
          `SELECT id FROM usuarios WHERE correo = $1 AND id <> $2`,
          [correo, auth.sub]
        );
        if (clash.rows.length) {
          return sendJson(res, 409, { error: 'Ese correo ya está en uso' });
        }
      }

      if (body.password_actual && body.password_nueva) {
        const current = await query(`SELECT password FROM usuarios WHERE id = $1`, [auth.sub]);
        if (String(current.rows[0].password) !== String(body.password_actual)) {
          return sendJson(res, 400, { error: 'La contraseña actual no es correcta' });
        }
        await query(
          `UPDATE usuarios SET password = $1, updated_at = now() WHERE id = $2`,
          [String(body.password_nueva), auth.sub]
        );
      }

      const updated = await query(
        `UPDATE usuarios SET
           nombre_completo = COALESCE($1, nombre_completo),
           telefono = COALESCE($2, telefono),
           correo = COALESCE($3, correo),
           updated_at = now()
         WHERE id = $4
         RETURNING id, nombre_completo, correo, telefono, rol_id`,
        [nombre, telefono, correo, auth.sub]
      );

      // Guardar dirección predeterminada si llega
      if (body.direccion) {
        const dir = body.direccion;
        const ciudadNombre = dir.ciudad || 'Asunción';
        let ciudad = await query(`SELECT id FROM ciudades WHERE nombre ILIKE $1`, [ciudadNombre]);
        if (!ciudad.rows.length) {
          ciudad = await query(
            `INSERT INTO ciudades (nombre) VALUES ($1) RETURNING id`,
            [ciudadNombre]
          );
        }

        await query(
          `UPDATE direcciones SET es_predeterminada = false WHERE usuario_id = $1`,
          [auth.sub]
        );
        await query(
          `INSERT INTO direcciones (usuario_id, ciudad_id, calle, numero, referencia, es_predeterminada)
           VALUES ($1,$2,$3,$4,$5,true)`,
          [
            auth.sub,
            ciudad.rows[0].id,
            dir.calle || dir.direccion || 'Sin calle',
            dir.numero || null,
            dir.referencia || null
          ]
        );
      }

      const u = updated.rows[0];
      return sendJson(res, 200, { user: { ...u, isAdmin: isAdminUser(u) } });
    }

    return sendJson(res, 405, { error: 'Método no permitido' });
  } catch (err) {
    sendError(res, err);
  }
};
