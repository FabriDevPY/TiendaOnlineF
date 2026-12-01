-- Esquema replicado desde PostgreSQL 14 local (TiendaOnline)
-- No modificar la base original; este script solo se aplica en Neon.

CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS ciudades (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS barrios (
  id SERIAL PRIMARY KEY,
  ciudad_id INTEGER NOT NULL REFERENCES ciudades(id) ON DELETE CASCADE,
  nombre VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS especificaciones (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS estados_pago (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS estados_pedido (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
  -- valores usados: pendiente, enviado (+ legacy preparando/camino/entregado/cancelado)
);

CREATE TABLE IF NOT EXISTS metodos_envio (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS metodos_pago (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS tipos_descuento (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  rol_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  nombre_completo VARCHAR(150) NOT NULL,
  correo VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL, -- texto plano: igual al id del usuario
  telefono VARCHAR(20),
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS direcciones (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  ciudad_id INTEGER NOT NULL REFERENCES ciudades(id) ON DELETE RESTRICT,
  barrio_id INTEGER REFERENCES barrios(id) ON DELETE SET NULL,
  calle VARCHAR(200) NOT NULL,
  numero VARCHAR(20),
  referencia VARCHAR(255),
  es_predeterminada BOOLEAN DEFAULT false
);

CREATE TABLE IF NOT EXISTS sucursales (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  ciudad_id INTEGER NOT NULL REFERENCES ciudades(id) ON DELETE RESTRICT,
  direccion VARCHAR(255) NOT NULL,
  telefono VARCHAR(20),
  latitud NUMERIC(10,7),
  longitud NUMERIC(10,7)
);

CREATE TABLE IF NOT EXISTS sucursal_horarios (
  id SERIAL PRIMARY KEY,
  sucursal_id INTEGER NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  dia_semana SMALLINT NOT NULL,
  hora_apertura TIME NOT NULL,
  hora_cierre TIME NOT NULL
);

CREATE TABLE IF NOT EXISTS productos (
  id SERIAL PRIMARY KEY,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  nombre VARCHAR(200) NOT NULL,
  descripcion TEXT,
  precio NUMERIC(12,0) NOT NULL,
  precio_antes NUMERIC(12,0),
  stock INTEGER NOT NULL DEFAULT 0,
  activo BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS producto_imagenes (
  id SERIAL PRIMARY KEY,
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  orden INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS producto_especificaciones (
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  especificacion_id INTEGER NOT NULL REFERENCES especificaciones(id) ON DELETE RESTRICT,
  valor VARCHAR(255) NOT NULL,
  PRIMARY KEY (producto_id, especificacion_id)
);

CREATE TABLE IF NOT EXISTS reseñas (
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  calificacion SMALLINT NOT NULL CHECK (calificacion >= 1 AND calificacion <= 5),
  comentario TEXT,
  created_at TIMESTAMP DEFAULT now(),
  PRIMARY KEY (producto_id, usuario_id)
);

CREATE TABLE IF NOT EXISTS carritos (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
  session_id VARCHAR(100),
  created_at TIMESTAMP DEFAULT now()
);

CREATE TABLE IF NOT EXISTS carrito_items (
  carrito_id INTEGER NOT NULL REFERENCES carritos(id) ON DELETE CASCADE,
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  cantidad INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (carrito_id, producto_id)
);

CREATE TABLE IF NOT EXISTS codigos_descuento (
  id SERIAL PRIMARY KEY,
  tipo_descuento_id INTEGER NOT NULL REFERENCES tipos_descuento(id) ON DELETE RESTRICT,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  valor NUMERIC(10,2) NOT NULL,
  fecha_inicio DATE,
  fecha_vencimiento DATE,
  usos_maximos INTEGER,
  usos_actuales INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pedidos (
  id SERIAL PRIMARY KEY,
  numero_pedido VARCHAR(20) NOT NULL UNIQUE,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  direccion_id INTEGER REFERENCES direcciones(id) ON DELETE SET NULL,
  sucursal_id INTEGER REFERENCES sucursales(id) ON DELETE SET NULL,
  metodo_envio_id INTEGER NOT NULL REFERENCES metodos_envio(id) ON DELETE RESTRICT,
  estado_id INTEGER NOT NULL REFERENCES estados_pedido(id) ON DELETE RESTRICT,
  codigo_descuento_id INTEGER REFERENCES codigos_descuento(id) ON DELETE SET NULL,
  costo_envio NUMERIC(12,0) NOT NULL DEFAULT 0,
  subtotal NUMERIC(12,0) NOT NULL,
  notas_entrega TEXT,
  created_at TIMESTAMP DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pedido_items (
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
  nombre_producto VARCHAR(200) NOT NULL,
  precio_unitario NUMERIC(12,0) NOT NULL,
  cantidad INTEGER NOT NULL,
  PRIMARY KEY (pedido_id, producto_id)
);

CREATE TABLE IF NOT EXISTS pagos (
  id SERIAL PRIMARY KEY,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  metodo_pago_id INTEGER NOT NULL REFERENCES metodos_pago(id) ON DELETE RESTRICT,
  estado_pago_id INTEGER NOT NULL REFERENCES estados_pago(id) ON DELETE RESTRICT,
  referencia_pasarela VARCHAR(100),
  monto NUMERIC(12,0) NOT NULL,
  procesado_en TIMESTAMP
);
