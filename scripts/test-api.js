(async () => {
  const base = 'http://localhost:3000';

  const health = await fetch(base + '/api/health').then((r) => r.json());
  console.log('health', health);

  const productos = await fetch(base + '/api/productos').then((r) => r.json());
  console.log('productos', productos.productos.length, productos.productos[0].nombre);

  const login = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario: '1', password: '1' })
  }).then((r) => r.json());
  console.log('login', login.user && login.user.nombre_completo, !!login.token);

  const token = login.token;
  const cartAdd = await fetch(base + '/api/carrito', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token
    },
    body: JSON.stringify({ producto_id: 1, cantidad: 1 })
  }).then((r) => r.json());
  console.log('carrito items', cartAdd.items && cartAdd.items.length);

  const pedido = await fetch(base + '/api/pedidos', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token
    },
    body: JSON.stringify({
      metodo_envio: 'domicilio',
      metodo_pago: 'tarjeta',
      costo_envio: 25000,
      direccion: { calle: 'Av. Test 123', ciudad: 'Asunción' },
      items: [{ producto_id: 4, cantidad: 1 }]
    })
  }).then((r) => r.json());
  console.log('pedido', pedido.pedido && pedido.pedido.id, pedido.error || 'OK');

  const pedidos = await fetch(base + '/api/pedidos', {
    headers: { Authorization: 'Bearer ' + token }
  }).then((r) => r.json());
  console.log('pedidos count', (pedidos.pedidos || []).length);

  console.log('API test OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
