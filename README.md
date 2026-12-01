# NEXUS Store — Calzado (Neon + Vercel)

Tienda web de zapatos conectada a **Neon PostgreSQL** y lista para desplegar en **Vercel**.

## Stack

- Frontend: HTML + Bootstrap + `js/api.js`
- Backend: **1** Serverless Function (`api/index.js`) + rewrites en `vercel.json`
- Compatible con Vercel Hobby (máx. 12 funciones). Verificar: `npm run verify:functions`
- Lógica de endpoints en `handlers/` (fuera de `/api`, no genera funciones)
- Base de datos: Neon PostgreSQL (`DATABASE_URL`)

## Variables de entorno

Copiá `.env.example` a `.env.local` y completá:

```
DATABASE_URL=postgresql://...@...neon.tech/TiendaOnline?sslmode=require
JWT_SECRET=un-secreto-largo
JWT_EXPIRES=7d
```

En Vercel: Project Settings → Environment Variables → agregá las mismas claves.

## Scripts

```bash
npm install
npm run migrate   # crea/actualiza esquema en Neon + catálogo de zapatos
npm run dev       # vercel dev (API + estáticos)
```

## Credenciales de prueba

- Usuario `1` / contraseña `1`
- Correo `cliente@nexus.com` / contraseña `nexus123`

## API principal

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/register` | Registro |
| GET | `/api/auth/me` | Usuario actual |
| GET | `/api/productos` | Catálogo |
| GET | `/api/productos/:id` | Detalle |
| GET/POST/PUT/DELETE | `/api/carrito` | CRUD carrito |
| GET/POST | `/api/pedidos` | Listar / crear pedido |
| GET/PUT | `/api/perfil` | Perfil y dirección |
| GET | `/api/sucursales` | Sucursales |
| GET | `/api/descuentos?codigo=` | Validar cupón |

## Notas

- La base **local original no se modifica**.
- El catálogo en Neon es de **calzado** (categorías, specs e imágenes adaptadas).
- Las credenciales de BD nunca se exponen en el frontend.
