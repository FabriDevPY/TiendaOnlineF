/**
 * Migra esquema + datos base desde PostgreSQL local a Neon,
 * y adapta el catálogo a zapatos (sin tocar la BD original).
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local') });

const LOCAL_URL =
  process.env.LOCAL_DATABASE_URL ||
  'postgresql://postgres:Db%40MBTech3218@localhost:5432/TiendaOnline';
const NEON_URL = process.env.DATABASE_URL;
if (!NEON_URL) {
  console.error('Falta DATABASE_URL en .env.local');
  process.exit(1);
}

const LOOKUP_TABLES = [
  'roles',
  'ciudades',
  'estados_pago',
  'estados_pedido',
  'metodos_envio',
  'metodos_pago',
  'tipos_descuento'
];

const SHOE_CATEGORIES = [
  { id: 1, nombre: 'Urbano', slug: 'urbano' },
  { id: 2, nombre: 'Formal', slug: 'formal' },
  { id: 3, nombre: 'Deportivo', slug: 'deportivo' },
  { id: 4, nombre: 'Botas', slug: 'botas' },
  { id: 5, nombre: 'Accesorios', slug: 'accesorios' }
];

const SHOE_SPECS = [
  { id: 1, nombre: 'Material' },
  { id: 2, nombre: 'Suela' },
  { id: 3, nombre: 'Cierre' },
  { id: 4, nombre: 'Altura del caña' },
  { id: 5, nombre: 'Peso' },
  { id: 6, nombre: 'Colores disponibles' },
  { id: 7, nombre: 'Talles' },
  { id: 8, nombre: 'Origen' },
  { id: 9, nombre: 'Uso recomendado' },
  { id: 10, nombre: 'Cuidado' }
];

const SHOE_PRODUCTS = [
  {
    id: 1,
    categoria_id: 1,
    nombre: 'Zapatillas Urbanas Bicolor, cuero y textil',
    descripcion:
      'Zapatillas urbanas con combinación de cuero y textil, ideales para el día a día. Plantilla acolchada y suela de goma antideslizante para caminar con comodidad por la ciudad.',
    precio: 380000,
    precio_antes: 447000,
    stock: 24,
    imagenes: [
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1600185365483-26d7a4cc7519?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Cuero y textil'],
      [2, 'Goma antideslizante'],
      [3, 'Cordones'],
      [5, '320 g c/u'],
      [6, 'Negro / Blanco'],
      [7, '38 al 44'],
      [9, 'Uso diario urbano']
    ]
  },
  {
    id: 2,
    categoria_id: 1,
    nombre: 'Mocasines Casuales de Gamuza Gris',
    descripcion:
      'Mocasines de gamuza gris con costuras reforzadas y plantilla acolchada. Un look casual elegante para oficina informal o salidas de fin de semana.',
    precio: 295000,
    precio_antes: null,
    stock: 18,
    imagenes: [
      'https://images.unsplash.com/photo-1533867617858-e7b97e060509?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1614252369475-531eba835eb1?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Gamuza'],
      [2, 'Goma flexible'],
      [3, 'Sin cordones'],
      [6, 'Gris'],
      [7, '39 al 44'],
      [9, 'Casual / smart casual']
    ]
  },
  {
    id: 3,
    categoria_id: 2,
    nombre: 'Zapatos Formales de Cuero Negro',
    descripcion:
      'Zapato formal de cuero genuino negro, suela de cuero y forro interior suave. Perfecto para oficina, eventos y ocasiones formales.',
    precio: 465000,
    precio_antes: null,
    stock: 4,
    imagenes: [
      'https://images.unsplash.com/photo-1460353581641-37baddab0fa2?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1449505278894-297fdb3edbc1?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1614253429340-98120bd6d753?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Cuero genuino'],
      [2, 'Cuero'],
      [3, 'Cordones'],
      [6, 'Negro'],
      [7, '38 al 45'],
      [9, 'Formal / oficina'],
      [10, 'Limpiar con crema de cuero']
    ]
  },
  {
    id: 4,
    categoria_id: 3,
    nombre: 'Zapatillas Running Ultralivianas',
    descripcion:
      'Zapatillas de running ultralivianas con malla transpirable, amortiguación reactiva y suela con gran tracción. Pensadas para entrenamientos y carreras diarias.',
    precio: 299000,
    precio_antes: 332000,
    stock: 30,
    imagenes: [
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1551107696-a4b0c56a6b80?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Malla sintética'],
      [2, 'Goma con tracción'],
      [3, 'Cordones'],
      [5, '245 g c/u'],
      [6, 'Gris / Naranja'],
      [7, '38 al 45'],
      [9, 'Running / gym']
    ]
  },
  {
    id: 5,
    categoria_id: 3,
    nombre: 'Zapatillas Training Transpirables',
    descripcion:
      'Modelo de training con buena ventilación, soporte lateral y suela estable para ejercicios de fuerza, HIIT y rutinas en gimnasio.',
    precio: 275000,
    precio_antes: null,
    stock: 22,
    imagenes: [
      'https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Textil técnico'],
      [2, 'Goma estable'],
      [3, 'Cordones'],
      [6, 'Negro / Rojo'],
      [7, '39 al 44'],
      [9, 'Training / gimnasio']
    ]
  },
  {
    id: 6,
    categoria_id: 4,
    nombre: 'Botines de Cuero Estilo Chelsea',
    descripcion:
      'Botines chelsea de cuero con elásticos laterales y suela de goma. Un clásico versátil que combina con jeans o pantalones formales.',
    precio: 520000,
    precio_antes: null,
    stock: 14,
    imagenes: [
      'https://images.unsplash.com/photo-1638247025967-b4cc79c17664?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1605812860427-4024433a70fd?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Cuero'],
      [2, 'Goma'],
      [3, 'Elásticos laterales'],
      [4, 'Tobillo'],
      [6, 'Marrón / Negro'],
      [7, '39 al 44'],
      [9, 'Casual / semi-formal']
    ]
  },
  {
    id: 7,
    categoria_id: 5,
    nombre: 'Kit de Cuidado para Calzado de Cuero',
    descripcion:
      'Kit completo con crema, cepillo y paño para mantener el brillo y la flexibilidad del cuero. Ideal para zapatos formales y botines.',
    precio: 89000,
    precio_antes: 111000,
    stock: 40,
    imagenes: [
      'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1511556820780-d912e36ad40d?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Crema + cepillo + paño'],
      [9, 'Cuidado de cuero'],
      [10, 'Aplicar en seco']
    ]
  },
  {
    id: 8,
    categoria_id: 4,
    nombre: 'Botas de Cuero Estilo Trabajador',
    descripcion:
      'Botas robustas de cuero con costuras reforzadas y suela resistente. Pensadas para uso diario exigente con un estilo industrial.',
    precio: 410000,
    precio_antes: null,
    stock: 16,
    imagenes: [
      'https://images.unsplash.com/photo-1605733160314-4fc7dac4bb16?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1520639888713-7851133b1ed0?auto=format&fit=crop&w=900&q=85'
    ],
    specs: [
      [1, 'Cuero engrosado'],
      [2, 'Goma reforzada'],
      [3, 'Cordones'],
      [4, 'Media caña'],
      [6, 'Marrón'],
      [7, '40 al 45'],
      [9, 'Uso diario / outdoor']
    ]
  }
];

const BRANCHES = [
  {
    id: 1,
    nombre: 'Sucursal Asunción',
    ciudad_id: 1,
    direccion: 'Av. Mariscal López c/ Brasil, Asunción',
    telefono: '+595 21 123-456',
    latitud: -25.2864600,
    longitud: -57.6470000
  },
  {
    id: 2,
    nombre: 'Sucursal San Lorenzo',
    ciudad_id: 2,
    direccion: 'Ruta 2 Mariscal Estigarribia, San Lorenzo',
    telefono: '+595 21 234-567',
    latitud: -25.3400000,
    longitud: -57.5200000
  },
  {
    id: 3,
    nombre: 'Sucursal Luque',
    ciudad_id: 3,
    direccion: 'Av. Aviadores del Chaco, Luque',
    telefono: '+595 21 345-678',
    latitud: -25.2700000,
    longitud: -57.4900000
  }
];

async function copyLookup(local, neon, table) {
  const { rows } = await local.query(`SELECT * FROM ${table} ORDER BY id`);
  if (!rows.length) return;
  for (const row of rows) {
    const cols = Object.keys(row);
    const vals = Object.values(row);
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
    await neon.query(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})
       ON CONFLICT (id) DO UPDATE SET ${cols
         .filter((c) => c !== 'id')
         .map((c) => `${c} = EXCLUDED.${c}`)
         .join(', ')}`,
      vals
    );
  }
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), true)`
  );
}

async function main() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const local = new Client({ connectionString: LOCAL_URL });
  const neon = new Client({
    connectionString: NEON_URL,
    ssl: { rejectUnauthorized: false }
  });

  await local.connect();
  await neon.connect();
  console.log('Conectado a local y Neon. Aplicando esquema...');

  await neon.query(schema);
  console.log('Esquema OK.');

  for (const table of LOOKUP_TABLES) {
    await copyLookup(local, neon, table);
    console.log(`Lookup migrado: ${table}`);
  }

  // Categorías de calzado (reemplazan hardware en Neon)
  for (const cat of SHOE_CATEGORIES) {
    await neon.query(
      `INSERT INTO categorias (id, nombre, slug) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, slug = EXCLUDED.slug`,
      [cat.id, cat.nombre, cat.slug]
    );
  }
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('categorias', 'id'), COALESCE((SELECT MAX(id) FROM categorias), 1), true)`
  );

  // Especificaciones de calzado
  await neon.query('DELETE FROM producto_especificaciones');
  await neon.query('DELETE FROM especificaciones');
  for (const spec of SHOE_SPECS) {
    await neon.query(
      `INSERT INTO especificaciones (id, nombre) VALUES ($1, $2)
       ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre`,
      [spec.id, spec.nombre]
    );
  }
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('especificaciones', 'id'), COALESCE((SELECT MAX(id) FROM especificaciones), 1), true)`
  );

  // Usuarios: admin original + demo compatible con login "1"/"1"
  const admin = (
    await local.query('SELECT * FROM usuarios ORDER BY id LIMIT 1')
  ).rows[0];
  if (admin) {
    await neon.query(
      `INSERT INTO usuarios (id, rol_id, nombre_completo, correo, password, telefono, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET
         rol_id = EXCLUDED.rol_id,
         nombre_completo = EXCLUDED.nombre_completo,
         correo = EXCLUDED.correo,
         password = EXCLUDED.password,
         telefono = EXCLUDED.telefono`,
      [
        admin.id,
        admin.rol_id,
        admin.nombre_completo,
        admin.correo,
        admin.password,
        admin.telefono,
        admin.created_at,
        admin.updated_at
      ]
    );
  }

  const demoHash = await bcrypt.hash('1', 10);
  await neon.query(
    `INSERT INTO usuarios (id, rol_id, nombre_completo, correo, password, telefono)
     VALUES (2, 1, 'Usuario Demo', '1', $1, '+595981000001')
     ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, correo = EXCLUDED.correo`,
    [demoHash]
  );
  // También permitir login por correo demo
  await neon.query(
    `INSERT INTO usuarios (id, rol_id, nombre_completo, correo, password, telefono)
     VALUES (3, 1, 'Cliente NEXUS', 'cliente@nexus.com', $1, '+595981000002')
     ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password`,
    [await bcrypt.hash('nexus123', 10)]
  );
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('usuarios', 'id'), COALESCE((SELECT MAX(id) FROM usuarios), 1), true)`
  );

  // Sucursales + horarios (vacías en origen; se cargan para la UI)
  for (const b of BRANCHES) {
    await neon.query(
      `INSERT INTO sucursales (id, nombre, ciudad_id, direccion, telefono, latitud, longitud)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET
         nombre = EXCLUDED.nombre,
         ciudad_id = EXCLUDED.ciudad_id,
         direccion = EXCLUDED.direccion,
         telefono = EXCLUDED.telefono,
         latitud = EXCLUDED.latitud,
         longitud = EXCLUDED.longitud`,
      [b.id, b.nombre, b.ciudad_id, b.direccion, b.telefono, b.latitud, b.longitud]
    );
  }
  await neon.query('DELETE FROM sucursal_horarios');
  for (const sucursalId of [1, 2, 3]) {
    for (let dia = 1; dia <= 6; dia++) {
      await neon.query(
        `INSERT INTO sucursal_horarios (sucursal_id, dia_semana, hora_apertura, hora_cierre)
         VALUES ($1, $2, '08:00', '18:00')`,
        [sucursalId, dia]
      );
    }
  }
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('sucursales', 'id'), COALESCE((SELECT MAX(id) FROM sucursales), 1), true)`
  );

  // Código de descuento de ejemplo
  await neon.query(
    `INSERT INTO codigos_descuento (id, tipo_descuento_id, codigo, valor, fecha_inicio, fecha_vencimiento, usos_maximos, usos_actuales)
     VALUES (1, 1, 'NEXUS10', 10, CURRENT_DATE - 7, CURRENT_DATE + 180, 100, 0)
     ON CONFLICT (id) DO UPDATE SET codigo = EXCLUDED.codigo, valor = EXCLUDED.valor`
  );

  // Productos de calzado
  await neon.query('DELETE FROM carrito_items');
  await neon.query('DELETE FROM pedido_items');
  await neon.query('DELETE FROM pagos');
  await neon.query('DELETE FROM pedidos');
  await neon.query('DELETE FROM producto_imagenes');
  await neon.query('DELETE FROM producto_especificaciones');
  await neon.query('DELETE FROM reseñas');
  await neon.query('DELETE FROM productos');

  for (const p of SHOE_PRODUCTS) {
    await neon.query(
      `INSERT INTO productos (id, categoria_id, nombre, descripcion, precio, precio_antes, stock, activo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,true)`,
      [p.id, p.categoria_id, p.nombre, p.descripcion, p.precio, p.precio_antes, p.stock]
    );
    for (let i = 0; i < p.imagenes.length; i++) {
      await neon.query(
        `INSERT INTO producto_imagenes (producto_id, url, orden) VALUES ($1, $2, $3)`,
        [p.id, p.imagenes[i], i + 1]
      );
    }
    for (const [specId, valor] of p.specs) {
      await neon.query(
        `INSERT INTO producto_especificaciones (producto_id, especificacion_id, valor)
         VALUES ($1, $2, $3)`,
        [p.id, specId, valor]
      );
    }
  }
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('productos', 'id'), COALESCE((SELECT MAX(id) FROM productos), 1), true)`
  );
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('producto_imagenes', 'id'), COALESCE((SELECT MAX(id) FROM producto_imagenes), 1), true)`
  );

  // Barrios de ejemplo
  const barrios = [
    [1, 1, 'Las Mercedes'],
    [2, 1, 'Villa Morra'],
    [3, 2, 'Centro'],
    [4, 3, 'Centro']
  ];
  for (const [id, ciudadId, nombre] of barrios) {
    await neon.query(
      `INSERT INTO barrios (id, ciudad_id, nombre) VALUES ($1,$2,$3)
       ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, ciudad_id = EXCLUDED.ciudad_id`,
      [id, ciudadId, nombre]
    );
  }
  await neon.query(
    `SELECT setval(pg_get_serial_sequence('barrios', 'id'), COALESCE((SELECT MAX(id) FROM barrios), 1), true)`
  );

  const counts = await neon.query(`
    SELECT 'categorias' AS t, COUNT(*)::int AS n FROM categorias
    UNION ALL SELECT 'productos', COUNT(*)::int FROM productos
    UNION ALL SELECT 'producto_imagenes', COUNT(*)::int FROM producto_imagenes
    UNION ALL SELECT 'usuarios', COUNT(*)::int FROM usuarios
    UNION ALL SELECT 'sucursales', COUNT(*)::int FROM sucursales
  `);
  console.log('Migración Neon completada:', counts.rows);

  await local.end();
  await neon.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
