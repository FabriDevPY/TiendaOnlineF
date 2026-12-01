const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'producto.html');
let html = fs.readFileSync(file, 'utf8');

const newScript = `    <script src="js/api.js"></script>
    <script>
        if (!NexusAPI.requireLogin('login.html')) { /* redirect */ }
        else {
            NexusAPI.wireUserMenu({ loginPath: 'login.html', logoutId: 'logoutLink' });

            const params = new URLSearchParams(window.location.search);
            const idProducto = Number(params.get('id')) || 1;
            let cantidad = 1;
            let productoActual = null;

            document.getElementById('qtyMas').addEventListener('click', () => {
                cantidad++;
                document.getElementById('qtyValor').textContent = cantidad;
            });
            document.getElementById('qtyMenos').addEventListener('click', () => {
                if (cantidad > 1) {
                    cantidad--;
                    document.getElementById('qtyValor').textContent = cantidad;
                }
            });

            document.querySelectorAll('.tabs-head button').forEach(btn => {
                btn.addEventListener('click', function () {
                    document.querySelectorAll('.tabs-head button').forEach(b => b.classList.remove('active'));
                    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
                    this.classList.add('active');
                    document.getElementById('tab-' + this.dataset.tab).classList.add('active');
                });
            });

            function renderProducto(producto) {
                productoActual = producto;
                document.getElementById('pageTitle').textContent = producto.nombre + ' - NEXUS Store';
                document.getElementById('breadcrumbCat').textContent = producto.categoria;
                document.getElementById('breadcrumbName').textContent = producto.nombre;
                document.getElementById('infoCategoria').textContent = producto.categoria;
                document.getElementById('infoNombre').textContent = producto.nombre;
                document.getElementById('infoRatingNum').textContent = Number(producto.rating || 4.5).toFixed(1);
                document.getElementById('infoReviewsCount').textContent = '(' + (producto.resenas || 0) + ' reseñas)';
                const estrellasLlenas = Math.round(Number(producto.rating || 4.5));
                document.getElementById('infoStars').textContent = '★'.repeat(estrellasLlenas) + '☆'.repeat(5 - estrellasLlenas);
                document.getElementById('infoPrecioAhora').textContent = NexusAPI.formatoGs(producto.precio);
                if (producto.precio_antes) {
                    document.getElementById('infoPrecioAntes').textContent = NexusAPI.formatoGs(producto.precio_antes);
                    const pct = producto.descuento_pct || Math.round((1 - producto.precio / producto.precio_antes) * 100);
                    const pctEl = document.getElementById('infoPct');
                    pctEl.textContent = '-' + pct + '%';
                    pctEl.style.display = 'inline-block';
                }
                document.getElementById('infoCuotas').textContent =
                    'o 6 cuotas de ' + NexusAPI.formatoGs(Math.round(producto.precio / 6)) + ' sin recargo';
                if (producto.stock_bajo) {
                    const stockEl = document.getElementById('infoStock');
                    stockEl.textContent = '⚠ Últimas unidades disponibles';
                    stockEl.classList.add('low');
                }
                const imagenes = producto.imagenes && producto.imagenes.length ? producto.imagenes : [''];
                const mainImage = document.getElementById('mainImage');
                mainImage.src = imagenes[0];
                mainImage.alt = producto.nombre;
                document.getElementById('galleryThumbs').innerHTML = imagenes.map((src, i) => \`
                    <div class="thumb \${i === 0 ? 'active' : ''}" data-src="\${src}">
                        <img src="\${src}" alt="Vista \${i + 1} de \${producto.nombre}">
                    </div>\`).join('');
                document.querySelectorAll('.thumb').forEach(thumb => {
                    thumb.addEventListener('click', function () {
                        document.querySelectorAll('.thumb').forEach(t => t.classList.remove('active'));
                        this.classList.add('active');
                        mainImage.src = this.dataset.src;
                    });
                });
                let badgesHtml = '';
                if (producto.descuento_pct) badgesHtml += '<span class="badge-discount">-' + producto.descuento_pct + '%</span>';
                if (producto.stock_bajo) badgesHtml += '<span class="badge-stock-alert">Últimas unidades</span>';
                document.getElementById('galleryBadges').innerHTML = badgesHtml;
                document.getElementById('tab-descripcion').textContent = producto.descripcion || '';
                document.getElementById('specsTable').innerHTML = (producto.specs || [])
                    .map(([label, valor]) => '<tr><td>' + label + '</td><td>' + valor + '</td></tr>')
                    .join('');

                const relacionados = producto.relacionados || [];
                document.getElementById('relatedGrid').innerHTML = relacionados.map((p) => \`
                    <div class="col-6 col-md-3">
                        <div class="product-card" data-id="\${p.id}">
                            <a href="producto.html?id=\${p.id}" class="product-link">
                                <div class="product-thumb"><img src="\${p.imagen || ''}" alt="\${p.nombre}"></div>
                            </a>
                            <div class="product-body">
                                <div class="product-cat">\${p.categoria}</div>
                                <a href="producto.html?id=\${p.id}" class="product-link">
                                    <div class="product-name">\${p.nombre}</div>
                                </a>
                                <div class="price-row">
                                    <span class="price-now">\${NexusAPI.formatoGs(p.precio)}</span>
                                    \${p.precio_antes ? '<span class="price-before-sm">' + NexusAPI.formatoGs(p.precio_antes) + '</span>' : ''}
                                </div>
                                <button type="button" class="btn-add">Agregar al carrito</button>
                            </div>
                        </div>
                    </div>\`).join('');

                document.querySelectorAll('#relatedGrid .btn-add').forEach(btn => {
                    btn.addEventListener('click', async function () {
                        const id = this.closest('.product-card').dataset.id;
                        const original = this.textContent;
                        this.disabled = true;
                        try {
                            await NexusAPI.agregarAlCarritoApi(id, 1);
                            this.textContent = '✓ Agregado';
                        } catch (err) {
                            alert(err.message || 'No se pudo agregar');
                        } finally {
                            setTimeout(() => {
                                this.textContent = original;
                                this.disabled = false;
                            }, 900);
                        }
                    });
                });
            }

            document.getElementById('btnAddDetail').addEventListener('click', async function () {
                if (!productoActual) return;
                try {
                    await NexusAPI.agregarAlCarritoApi(productoActual.id, cantidad, {
                        id: String(productoActual.id),
                        nombre: productoActual.nombre,
                        precio: productoActual.precio,
                        imagen: (productoActual.imagenes || [])[0]
                    });
                    const feedback = document.getElementById('buyFeedback');
                    feedback.classList.add('show');
                    setTimeout(() => feedback.classList.remove('show'), 2000);
                } catch (err) {
                    alert(err.message || 'No se pudo agregar al carrito');
                }
            });

            (async function init() {
                try {
                    await NexusAPI.syncCarritoDesdeApi();
                    const data = await NexusAPI.api('/api/productos/' + idProducto);
                    renderProducto(data.producto);
                } catch (err) {
                    document.getElementById('infoNombre').textContent = err.message || 'Producto no encontrado';
                }
            })();
        }
    </script>`;

const re = /    <script>[\s\S]*?<\/script>\s*(?=\s*<\/body>)/;
if (!re.test(html)) {
  console.error('No se encontró el bloque script de producto.html');
  process.exit(1);
}
html = html.replace(re, newScript + '\n\n');
fs.writeFileSync(file, html);
console.log('producto.html actualizado');
