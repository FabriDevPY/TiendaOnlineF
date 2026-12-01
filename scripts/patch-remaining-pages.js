const fs = require('fs');
const path = require('path');

function replaceScript(filePath, newScript) {
  let html = fs.readFileSync(filePath, 'utf8');
  const re = /    <script>[\s\S]*?<\/script>\s*(?=\s*<\/body>)/;
  if (!re.test(html)) {
    throw new Error('No script block in ' + filePath);
  }
  html = html.replace(re, newScript + '\n\n');
  fs.writeFileSync(filePath, html);
  console.log('OK', path.basename(filePath));
}

const carritoScript = `    <script src="../js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('../login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: '../login.html', logoutId: 'headerLogoutLink' });

            const ENVIO_ESTIMADO = 25000;
            let descuentoPct = 0;

            function renderCarrito(carrito) {
                const cartWrap = document.getElementById('cartWrap');
                const emptyCart = document.getElementById('emptyCart');
                const itemsList = document.getElementById('cartItemsList');
                const itemCountLabel = document.getElementById('itemCountLabel');
                const btnCheckout = document.getElementById('btnCheckout');
                const steps = document.querySelector('.checkout-steps');

                if (!carrito.length) {
                    cartWrap.classList.add('hide');
                    if (steps) steps.classList.add('hide');
                    emptyCart.classList.add('show');
                    return;
                }

                cartWrap.classList.remove('hide');
                if (steps) steps.classList.remove('hide');
                emptyCart.classList.remove('show');

                const totalItems = carrito.reduce((acc, item) => acc + item.cantidad, 0);
                itemCountLabel.textContent = '(' + totalItems + ')';

                itemsList.innerHTML = carrito.map(item => \`
                    <div class="cart-item" data-id="\${item.id}">
                        <img src="\${item.imagen}" alt="\${item.nombre}">
                        <div class="cart-item-info">
                            <div class="cart-item-name">\${item.nombre}</div>
                            <div class="cart-item-unit">\${NexusAPI.formatoGs(item.precio)} c/u</div>
                        </div>
                        <div class="qty-control">
                            <button type="button" class="qty-menos">−</button>
                            <span>\${item.cantidad}</span>
                            <button type="button" class="qty-mas">+</button>
                        </div>
                        <div class="cart-item-price">
                            <strong>\${NexusAPI.formatoGs(item.precio * item.cantidad)}</strong>
                        </div>
                        <button type="button" class="remove-item" title="Quitar">✕</button>
                    </div>\`).join('');

                let subtotal = carrito.reduce((acc, item) => acc + item.precio * item.cantidad, 0);
                if (descuentoPct > 0) subtotal = Math.round(subtotal * (1 - descuentoPct / 100));
                const total = subtotal + ENVIO_ESTIMADO;

                document.getElementById('resumenSubtotal').textContent = NexusAPI.formatoGs(subtotal);
                document.getElementById('resumenEnvio').textContent = NexusAPI.formatoGs(ENVIO_ESTIMADO);
                document.getElementById('resumenTotal').textContent = NexusAPI.formatoGs(total);
                btnCheckout.disabled = false;

                itemsList.querySelectorAll('.cart-item').forEach(fila => {
                    const id = fila.dataset.id;
                    fila.querySelector('.qty-mas').addEventListener('click', () => cambiarCantidad(id, 1));
                    fila.querySelector('.qty-menos').addEventListener('click', () => cambiarCantidad(id, -1));
                    fila.querySelector('.remove-item').addEventListener('click', () => quitarProducto(id));
                });
            }

            async function refresh() {
                const items = await NexusAPI.syncCarritoDesdeApi();
                renderCarrito(items);
            }

            async function cambiarCantidad(id, delta) {
                const carrito = NexusAPI.obtenerCarritoLocal();
                const item = carrito.find(p => String(p.id) === String(id));
                if (!item) return;
                const nueva = item.cantidad + delta;
                try {
                    if (NexusAPI.getToken()) {
                        await NexusAPI.api('/api/carrito', {
                            method: 'PUT',
                            body: JSON.stringify({ producto_id: Number(id), cantidad: nueva })
                        });
                    }
                    await refresh();
                } catch (err) {
                    alert(err.message || 'No se pudo actualizar');
                }
            }

            async function quitarProducto(id) {
                try {
                    if (NexusAPI.getToken()) {
                        await NexusAPI.api('/api/carrito?producto_id=' + encodeURIComponent(id), { method: 'DELETE' });
                    } else {
                        NexusAPI.guardarCarritoLocal(NexusAPI.obtenerCarritoLocal().filter(p => String(p.id) !== String(id)));
                    }
                    await refresh();
                } catch (err) {
                    alert(err.message || 'No se pudo quitar');
                }
            }

            document.getElementById('vaciarCarrito').addEventListener('click', async () => {
                try {
                    if (NexusAPI.getToken()) {
                        await NexusAPI.api('/api/carrito', { method: 'DELETE' });
                    } else {
                        NexusAPI.guardarCarritoLocal([]);
                    }
                    await refresh();
                } catch (err) {
                    alert(err.message || 'No se pudo vaciar');
                }
            });

            document.getElementById('promoBtn').addEventListener('click', async () => {
                const codigo = document.getElementById('promoInput').value.trim();
                if (!codigo) return;
                try {
                    const data = await NexusAPI.api('/api/descuentos?codigo=' + encodeURIComponent(codigo));
                    descuentoPct = Number(data.descuento.valor) || 0;
                    sessionStorage.setItem('codigoDescuento', codigo);
                    alert('Código aplicado: ' + descuentoPct + '% de descuento');
                    await refresh();
                } catch (err) {
                    alert(err.message || 'Código no válido');
                }
            });

            document.getElementById('btnCheckout').addEventListener('click', () => {
                window.location.href = '../envio.html';
            });

            refresh();
        }
    </script>`;

const pedidosScript = `    <script src="../js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('../login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: '../login.html', logoutId: 'headerLogoutLink' });

            const ESTADOS = {
                preparando: { label: 'Preparando', badgeClass: 'preparando' },
                camino: { label: 'En camino', badgeClass: 'camino' },
                entregado: { label: 'Entregado', badgeClass: 'entregado' },
                cancelado: { label: 'Cancelado', badgeClass: 'cancelado' }
            };
            const PASOS_TIMELINE = ['Confirmado', 'Preparando', 'Enviado', 'Entregado'];
            let pedidos = [];
            let filtro = 'todos';

            function pasoActual(estado) {
                if (estado === 'preparando') return 1;
                if (estado === 'camino') return 2;
                if (estado === 'entregado') return 3;
                return 0;
            }

            function construirTimeline(pedido) {
                if (pedido.estado === 'cancelado') return '<div class="timeline cancelado">Pedido cancelado</div>';
                const actual = pasoActual(pedido.estado);
                return '<div class="timeline">' + PASOS_TIMELINE.map((paso, i) =>
                    '<div class="timeline-step ' + (i <= actual ? 'done' : '') + '"><span>' + paso + '</span></div>'
                ).join('') + '</div>';
            }

            function construirItemsHtml(items) {
                return (items || []).map(item => \`
                    <div class="order-item">
                        <img src="\${item.img || ''}" alt="">
                        <div>
                            <strong>\${item.nombre}</strong>
                            <div>Cant: \${item.cantidad} · \${NexusAPI.formatoGs(item.precio)}</div>
                        </div>
                    </div>\`).join('');
            }

            function construirThumbsHtml(items) {
                return (items || []).slice(0, 4).map(i => '<img src="' + (i.img || '') + '" alt="">').join('');
            }

            function calcularSubtotal(items) {
                return (items || []).reduce((a, i) => a + Number(i.precio) * Number(i.cantidad), 0);
            }

            function construirTarjetaPedido(pedido) {
                const estado = ESTADOS[pedido.estado] || ESTADOS.preparando;
                const subtotal = calcularSubtotal(pedido.items);
                const total = subtotal + Number(pedido.envio || 0);
                const fecha = pedido.fecha ? new Date(pedido.fecha).toLocaleDateString('es-PY', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
                return \`
                <article class="order-card" data-estado="\${pedido.estado}">
                    <div class="order-head">
                        <div>
                            <div class="order-id">\${pedido.id}</div>
                            <div class="order-date">\${fecha}</div>
                        </div>
                        <span class="badge \${estado.badgeClass}">\${estado.label}</span>
                    </div>
                    <div class="order-thumbs">\${construirThumbsHtml(pedido.items)}</div>
                    \${construirTimeline(pedido)}
                    <div class="order-items">\${construirItemsHtml(pedido.items)}</div>
                    <div class="order-meta">
                        <div><span>Envío</span><strong>\${pedido.direccion || '—'}</strong></div>
                        <div><span>Pago</span><strong>\${pedido.metodoPago || '—'}</strong></div>
                        <div><span>Total</span><strong>\${NexusAPI.formatoGs(total)}</strong></div>
                    </div>
                </article>\`;
            }

            function renderPedidos() {
                const term = (document.getElementById('orderSearch').value || '').toLowerCase();
                const list = pedidos.filter(p => {
                    const estadoOk = filtro === 'todos' || p.estado === filtro;
                    const text = (p.id + ' ' + (p.items || []).map(i => i.nombre).join(' ')).toLowerCase();
                    return estadoOk && (!term || text.includes(term));
                });
                const ordersList = document.getElementById('ordersList');
                const emptyState = document.getElementById('emptyState');
                if (!list.length) {
                    ordersList.innerHTML = '';
                    emptyState.style.display = 'block';
                } else {
                    emptyState.style.display = 'none';
                    ordersList.innerHTML = list.map(construirTarjetaPedido).join('');
                }
                renderResumen();
            }

            function renderResumen() {
                const total = pedidos.length;
                const activos = pedidos.filter(p => p.estado === 'preparando' || p.estado === 'camino').length;
                const entregados = pedidos.filter(p => p.estado === 'entregado').length;
                const elTotal = document.getElementById('statTotal');
                const elActivos = document.getElementById('statActivos');
                const elEntregados = document.getElementById('statEntregados');
                if (elTotal) elTotal.textContent = total;
                if (elActivos) elActivos.textContent = activos;
                if (elEntregados) elEntregados.textContent = entregados;
            }

            document.getElementById('filterChips').addEventListener('click', (e) => {
                const btn = e.target.closest('.filter-chip');
                if (!btn) return;
                document.querySelectorAll('.filter-chip').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                filtro = btn.dataset.filter;
                renderPedidos();
            });
            document.getElementById('orderSearch').addEventListener('input', renderPedidos);

            (async function init() {
                try {
                    await NexusAPI.syncCarritoDesdeApi();
                    const data = await NexusAPI.api('/api/pedidos');
                    pedidos = data.pedidos || [];
                    renderPedidos();
                } catch (err) {
                    document.getElementById('ordersList').innerHTML =
                        '<div class="empty-state show"><p>' + (err.message || 'Error al cargar pedidos') + '</p></div>';
                }
            })();
        }
    </script>`;

const perfilScript = `    <script src="js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: 'login.html', logoutId: 'headerLogoutLink' });

            (async function init() {
                try {
                    await NexusAPI.syncCarritoDesdeApi();
                    const data = await NexusAPI.api('/api/perfil');
                    const user = data.user;
                    const dir = (data.direcciones || [])[0] || {};

                    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
                    setVal('nombreCompleto', user.nombre_completo);
                    setVal('correo', user.correo);
                    setVal('telefono', user.telefono);
                    setVal('direccion', [dir.calle, dir.numero].filter(Boolean).join(' '));
                    setVal('ciudad', dir.ciudad);
                    setVal('referencia', dir.referencia);

                    const greet = document.getElementById('perfilNombre');
                    if (greet) greet.textContent = user.nombre_completo;
                    const resumenCarrito = document.getElementById('resumenCarrito');
                    if (resumenCarrito) {
                        const count = NexusAPI.obtenerCarritoLocal().reduce((a, i) => a + i.cantidad, 0);
                        resumenCarrito.textContent = count;
                    }
                } catch (err) {
                    alert(err.message || 'No se pudo cargar el perfil');
                }
            })();

            const form = document.getElementById('perfilForm') || document.querySelector('form');
            if (form) {
                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    try {
                        const payload = {
                            nombre_completo: document.getElementById('nombreCompleto')?.value?.trim(),
                            correo: document.getElementById('correo')?.value?.trim(),
                            telefono: document.getElementById('telefono')?.value?.trim(),
                            direccion: {
                                calle: document.getElementById('direccion')?.value?.trim(),
                                ciudad: document.getElementById('ciudad')?.value?.trim() || 'Asunción',
                                referencia: document.getElementById('referencia')?.value?.trim()
                            }
                        };
                        const passActual = document.getElementById('passwordActual')?.value;
                        const passNueva = document.getElementById('passwordNueva')?.value;
                        if (passActual && passNueva) {
                            payload.password_actual = passActual;
                            payload.password_nueva = passNueva;
                        }
                        const data = await NexusAPI.api('/api/perfil', {
                            method: 'PUT',
                            body: JSON.stringify(payload)
                        });
                        NexusAPI.setSession(NexusAPI.getToken(), {
                            ...NexusAPI.getUser(),
                            ...data.user
                        });
                        alert('Perfil actualizado correctamente');
                    } catch (err) {
                        alert(err.message || 'No se pudo guardar');
                    }
                });
            }
        }
    </script>`;

const sucursalesScript = `    <script src="js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: 'login.html', logoutId: 'headerLogoutLink' });

            const DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

            (async function init() {
                try {
                    await NexusAPI.syncCarritoDesdeApi();
                    const data = await NexusAPI.api('/api/sucursales');
                    const grid = document.querySelector('.branch-grid');
                    if (!grid) return;
                    grid.innerHTML = (data.sucursales || []).map((s, idx) => {
                        const horario = (s.horarios && s.horarios[0])
                            ? (DIAS[s.horarios[0].dia_semana] + ' a sábado, ' + String(s.horarios[0].hora_apertura).slice(0,5) + ' a ' + String(s.horarios[0].hora_cierre).slice(0,5))
                            : 'Lunes a sábado, 08:00 a 18:00';
                        const q = encodeURIComponent(s.ciudad + ', Paraguay');
                        return \`
                        <div class="branch-card">
                            <iframe class="branch-map" loading="lazy" src="https://maps.google.com/maps?q=\${q}&t=&z=13&ie=UTF8&iwloc=&output=embed"></iframe>
                            <div class="branch-body">
                                <span class="branch-badge">\${idx === 0 ? 'Casa central' : 'Sucursal'}</span>
                                <h3>\${s.nombre}</h3>
                                <div class="branch-detail"><span class="icon">⌖</span><span>\${s.direccion}</span></div>
                                <div class="branch-detail"><span class="icon">☎</span><span>\${s.telefono || '—'}</span></div>
                                <div class="branch-detail"><span class="icon">🕒</span><span>\${horario}</span></div>
                                <a class="branch-link" href="https://maps.google.com/maps?q=\${q}" target="_blank" rel="noopener">Cómo llegar →</a>
                            </div>
                        </div>\`;
                    }).join('');
                } catch (err) {
                    console.error(err);
                }
            })();
        }
    </script>`;

const envioScript = `    <script src="js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: 'login.html', logoutId: 'headerLogoutLink' });

            let costoEnvio = 25000;

            function actualizarResumen() {
                const carrito = NexusAPI.obtenerCarritoLocal();
                const subtotal = carrito.reduce((a, i) => a + i.precio * i.cantidad, 0);
                const elSub = document.getElementById('resumenSubtotal');
                const elEnv = document.getElementById('resumenEnvio');
                const elTot = document.getElementById('resumenTotal');
                if (elSub) elSub.textContent = NexusAPI.formatoGs(subtotal);
                if (elEnv) elEnv.textContent = NexusAPI.formatoGs(costoEnvio);
                if (elTot) elTot.textContent = NexusAPI.formatoGs(subtotal + costoEnvio);
            }

            (async function init() {
                await NexusAPI.syncCarritoDesdeApi();
                const carrito = NexusAPI.obtenerCarritoLocal();
                if (!carrito.length) {
                    alert('Tu carrito está vacío');
                    window.location.href = 'cuenta/carrito.html';
                    return;
                }
                try {
                    const perfil = await NexusAPI.api('/api/perfil');
                    const dir = (perfil.direcciones || [])[0];
                    if (dir) {
                        const set = (id, v) => { const el = document.getElementById(id); if (el && !el.value) el.value = v || ''; };
                        set('calle', dir.calle);
                        set('numero', dir.numero);
                        set('ciudad', dir.ciudad);
                        set('referencia', dir.referencia);
                        set('telefono', perfil.user.telefono);
                        set('nombre', perfil.user.nombre_completo);
                    }
                } catch (_) {}
                actualizarResumen();
            })();

            document.querySelectorAll('.shipping-option, .envio-option, [data-envio]').forEach(opt => {
                opt.addEventListener('click', function () {
                    document.querySelectorAll('.shipping-option, .envio-option, [data-envio]').forEach(o => o.classList.remove('active', 'selected'));
                    this.classList.add('active');
                    const tipo = this.dataset.envio || this.dataset.method || 'domicilio';
                    costoEnvio = tipo === 'sucursal' ? 0 : 25000;
                    actualizarResumen();
                });
            });

            const btn = document.getElementById('btnContinuar');
            if (btn) {
                btn.addEventListener('click', function () {
                    const metodo = document.querySelector('.shipping-option.active, .envio-option.active, [data-envio].active');
                    const metodoEnvio = (metodo && (metodo.dataset.envio || metodo.dataset.method)) || 'domicilio';
                    const datosEnvio = {
                        metodo_envio: metodoEnvio,
                        costo_envio: costoEnvio,
                        nombre: document.getElementById('nombre')?.value?.trim() || '',
                        telefono: document.getElementById('telefono')?.value?.trim() || '',
                        calle: document.getElementById('calle')?.value?.trim() || document.getElementById('direccion')?.value?.trim() || '',
                        numero: document.getElementById('numero')?.value?.trim() || '',
                        ciudad: document.getElementById('ciudad')?.value?.trim() || 'Asunción',
                        referencia: document.getElementById('referencia')?.value?.trim() || '',
                        sucursal_id: Number(document.getElementById('sucursalSelect')?.value) || null,
                        notas: document.getElementById('notas')?.value?.trim() || ''
                    };
                    sessionStorage.setItem('envioData', JSON.stringify(datosEnvio));
                    window.location.href = 'pago.html';
                });
            }
        }
    </script>`;

const pagoScript = `    <script src="js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: 'login.html', logoutId: 'headerLogoutLink' });

            (async function init() {
                await NexusAPI.syncCarritoDesdeApi();
                const carrito = NexusAPI.obtenerCarritoLocal();
                const envioData = JSON.parse(sessionStorage.getItem('envioData') || 'null');
                if (!carrito.length) {
                    alert('Tu carrito está vacío');
                    window.location.href = 'cuenta/carrito.html';
                    return;
                }
                if (!envioData) {
                    window.location.href = 'envio.html';
                    return;
                }

                const subtotal = carrito.reduce((a, i) => a + i.precio * i.cantidad, 0);
                const envio = Number(envioData.costo_envio || 0);
                const elSub = document.getElementById('resumenSubtotal');
                const elEnv = document.getElementById('resumenEnvio');
                const elTot = document.getElementById('resumenTotal');
                if (elSub) elSub.textContent = NexusAPI.formatoGs(subtotal);
                if (elEnv) elEnv.textContent = NexusAPI.formatoGs(envio);
                if (elTot) elTot.textContent = NexusAPI.formatoGs(subtotal + envio);

                const form = document.getElementById('pagoForm') || document.querySelector('form');
                const btnPagar = document.getElementById('btnPagar') || document.getElementById('btnConfirmar');

                async function confirmarPago(e) {
                    if (e) e.preventDefault();
                    const metodoPagoEl = document.querySelector('input[name="metodoPago"]:checked, .pago-option.active, [data-pago].active');
                    const metodoPago = (metodoPagoEl && (metodoPagoEl.value || metodoPagoEl.dataset.pago)) || 'tarjeta';

                    try {
                        if (btnPagar) btnPagar.disabled = true;
                        const payload = {
                            metodo_envio: envioData.metodo_envio || 'domicilio',
                            metodo_pago: metodoPago,
                            costo_envio: envio,
                            sucursal_id: envioData.sucursal_id,
                            codigo_descuento: sessionStorage.getItem('codigoDescuento') || null,
                            notas_entrega: envioData.notas || null,
                            direccion: {
                                calle: envioData.calle,
                                numero: envioData.numero,
                                ciudad: envioData.ciudad,
                                referencia: envioData.referencia
                            },
                            items: carrito.map(i => ({ producto_id: Number(i.id), cantidad: i.cantidad }))
                        };
                        const data = await NexusAPI.api('/api/pedidos', {
                            method: 'POST',
                            body: JSON.stringify(payload)
                        });
                        NexusAPI.guardarCarritoLocal([]);
                        sessionStorage.removeItem('envioData');
                        sessionStorage.removeItem('codigoDescuento');
                        sessionStorage.setItem('ultimoPedido', JSON.stringify(data.pedido));
                        window.location.href = 'confirmacion.html';
                    } catch (err) {
                        alert(err.message || 'No se pudo procesar el pago');
                        if (btnPagar) btnPagar.disabled = false;
                    }
                }

                if (form) form.addEventListener('submit', confirmarPago);
                if (btnPagar) btnPagar.addEventListener('click', confirmarPago);
            })();
        }
    </script>`;

const confirmacionScript = `    <script src="js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: 'login.html', logoutId: 'headerLogoutLink' });
            const pedido = JSON.parse(sessionStorage.getItem('ultimoPedido') || 'null');
            if (!pedido) {
                window.location.href = 'index.html';
            } else {
                const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
                setText('pedidoNumero', pedido.id);
                setText('pedidoTotal', NexusAPI.formatoGs(pedido.total || ((pedido.subtotal || 0) + (pedido.envio || 0))));
                setText('pedidoSubtotal', NexusAPI.formatoGs(pedido.subtotal || 0));
                setText('pedidoEnvio', NexusAPI.formatoGs(pedido.envio || 0));
                setText('pedidoEstado', pedido.estado || 'preparando');
            }
        }
    </script>`;

replaceScript(path.join(__dirname, '..', 'cuenta', 'carrito.html'), carritoScript);
replaceScript(path.join(__dirname, '..', 'cuenta', 'mis-pedidos.html'), pedidosScript);
replaceScript(path.join(__dirname, '..', 'perfil.html'), perfilScript);
replaceScript(path.join(__dirname, '..', 'sucursales.html'), sucursalesScript);
replaceScript(path.join(__dirname, '..', 'envio.html'), envioScript);
replaceScript(path.join(__dirname, '..', 'pago.html'), pagoScript);
replaceScript(path.join(__dirname, '..', 'confirmacion.html'), confirmacionScript);

console.log('Páginas restantes actualizadas');
