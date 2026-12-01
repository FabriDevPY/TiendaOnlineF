(async () => {
  const base = 'http://localhost:3000';

  const loginAdmin = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario: '1', password: '1' })
  }).then((r) => r.json());
  console.log('admin login', loginAdmin.user && loginAdmin.user.isAdmin, loginAdmin.error || 'OK');

  const loginUser2 = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario: '2', password: '2' })
  }).then((r) => r.json());
  console.log('user2 login', loginUser2.user && loginUser2.user.isAdmin === false, !!loginUser2.token);

  const denied = await fetch(base + '/api/admin/pedidos', {
    headers: { Authorization: 'Bearer ' + loginUser2.token }
  }).then((r) => r.json());
  console.log('user2 admin denied', denied.error);

  const created = await fetch(base + '/api/productos', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + loginAdmin.token
    },
    body: JSON.stringify({
      nombre: 'Sandalias Test Admin',
      categoria_id: 1,
      descripcion: 'Producto de prueba admin',
      precio: 150000,
      precio_antes: 180000,
      stock: 7,
      activo: true,
      imagen: 'https://images.unsplash.com/photo-1603484477859-abe6a823487e?auto=format&fit=crop&w=900&q=85',
      especificaciones: [{ nombre: 'Material', valor: 'Sintético' }]
    })
  }).then((r) => r.json());
  console.log('create product', created.producto && created.producto.id, created.error || 'OK');

  const pedidos = await fetch(base + '/api/admin/pedidos?estado=pendiente', {
    headers: { Authorization: 'Bearer ' + loginAdmin.token }
  }).then((r) => r.json());
  console.log('pendientes', (pedidos.pedidos || []).length);

  if ((pedidos.pedidos || []).length) {
    const p = pedidos.pedidos[0];
    const upd = await fetch(base + '/api/admin/pedidos', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + loginAdmin.token
      },
      body: JSON.stringify({ pedido_id: p.pedido_id, estado: 'enviado' })
    }).then((r) => r.json());
    console.log('mark enviado', upd.pedido && upd.pedido.estado, upd.error || 'OK');
  }

  console.log('admin test OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
