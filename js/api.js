(function (global) {
  const API_BASE = '';

  function getToken() {
    return sessionStorage.getItem('authToken') || '';
  }

  function getUser() {
    try {
      return JSON.parse(sessionStorage.getItem('authUser') || 'null');
    } catch {
      return null;
    }
  }

  function isAdmin() {
    const user = getUser();
    return !!(user && Number(user.id) === 1);
  }

  function setSession(token, user) {
    const normalized = Object.assign({}, user, {
      isAdmin: !!(user && Number(user.id) === 1)
    });
    sessionStorage.setItem('authToken', token);
    sessionStorage.setItem('authUser', JSON.stringify(normalized));
    sessionStorage.setItem('isLoggedIn', 'true');
    sessionStorage.setItem('sesionActiva', 'true');
    sessionStorage.setItem('authenticatedUser', String(normalized.id));
    sessionStorage.setItem('usuarioActivo', normalized.nombre_completo);
  }

  function clearSession() {
    [
      'authToken',
      'authUser',
      'isLoggedIn',
      'sesionActiva',
      'authenticatedUser',
      'usuarioActivo',
      'perfilUsuario',
      'cartCount',
      'envioData',
      'ultimoPedido'
    ].forEach((k) => sessionStorage.removeItem(k));
  }

  function requireLogin(loginPath) {
    if (sessionStorage.getItem('isLoggedIn') !== 'true' || !getToken()) {
      window.location.href = loginPath || 'login.html';
      return false;
    }
    return true;
  }

  async function api(path, options = {}) {
    const headers = Object.assign(
      { 'Content-Type': 'application/json' },
      options.headers || {}
    );
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
      response = await fetch(API_BASE + path, {
        ...options,
        headers
      });
    } catch (err) {
      const error = new Error('No se pudo conectar con el servidor. Intentá de nuevo.');
      error.network = true;
      throw error;
    }

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      const error = new Error(data.error || `Error ${response.status}`);
      error.status = response.status;
      error.data = data;
      if (response.status === 401) {
        clearSession();
      }
      throw error;
    }
    return data;
  }

  function formatoGs(numero) {
    return '₲ ' + Number(numero || 0).toLocaleString('es-PY');
  }

  // Carrito local como caché visual + sync con API
  function obtenerCarritoLocal() {
    return JSON.parse(localStorage.getItem('carrito') || '[]');
  }

  function guardarCarritoLocal(items) {
    localStorage.setItem('carrito', JSON.stringify(items || []));
    const total = (items || []).reduce((acc, i) => acc + Number(i.cantidad || 0), 0);
    sessionStorage.setItem('cartCount', String(total));
    document.querySelectorAll('#cartCount').forEach((el) => {
      el.textContent = String(total);
    });
  }

  async function syncCarritoDesdeApi() {
    if (!getToken()) return obtenerCarritoLocal();
    try {
      const data = await api('/api/carrito');
      const items = (data.items || []).map((i) => ({
        id: String(i.id),
        nombre: i.nombre,
        precio: Number(i.precio),
        imagen: i.imagen,
        cantidad: Number(i.cantidad),
        categoria: i.categoria
      }));
      guardarCarritoLocal(items);
      return items;
    } catch {
      return obtenerCarritoLocal();
    }
  }

  async function agregarAlCarritoApi(productoId, cantidad, fallbackItem) {
    if (getToken()) {
      const data = await api('/api/carrito', {
        method: 'POST',
        body: JSON.stringify({ producto_id: Number(productoId), cantidad: cantidad || 1 })
      });
      const items = (data.items || []).map((i) => ({
        id: String(i.id),
        nombre: i.nombre,
        precio: Number(i.precio),
        imagen: i.imagen,
        cantidad: Number(i.cantidad),
        categoria: i.categoria
      }));
      guardarCarritoLocal(items);
      return items;
    }

    const carrito = obtenerCarritoLocal();
    const existing = carrito.find((p) => String(p.id) === String(productoId));
    if (existing) existing.cantidad += cantidad || 1;
    else carrito.push(Object.assign({ cantidad: cantidad || 1 }, fallbackItem));
    guardarCarritoLocal(carrito);
    return carrito;
  }

  function wireUserMenu(options) {
    const opts = options || {};
    const userMenuBtn = document.getElementById(opts.menuBtnId || 'userMenuBtn');
    const userDropdown = document.getElementById(opts.dropdownId || 'userDropdown');
    const greet = document.getElementById(opts.greetId || 'userGreetName');
    const logoutLink = document.getElementById(opts.logoutId || 'logoutLink') ||
      document.getElementById('headerLogoutLink');

    const user = getUser();
    if (greet && user) greet.textContent = user.nombre_completo || 'Usuario';

    // Solo id=1 ve el enlace de administración
    if (userDropdown) {
      userDropdown.querySelectorAll('[data-admin-only]').forEach((el) => el.remove());
      if (isAdmin()) {
        const adminHref = opts.adminPath || 'admin.html';
        const link = document.createElement('a');
        link.href = adminHref;
        link.setAttribute('data-admin-only', '1');
        link.textContent = 'Panel admin';
        const logout = logoutLink || userDropdown.lastElementChild;
        if (logout && logout.parentNode === userDropdown) {
          userDropdown.insertBefore(link, logout);
        } else {
          userDropdown.appendChild(link);
        }
      }
    }

    if (userMenuBtn && userDropdown) {
      userMenuBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        userDropdown.classList.toggle('show');
      });
      document.addEventListener('click', function () {
        userDropdown.classList.remove('show');
      });
    }

    if (logoutLink) {
      logoutLink.addEventListener('click', function (e) {
        e.preventDefault();
        clearSession();
        window.location.href = opts.loginPath || 'login.html';
      });
    }
  }

  function requireAdmin(loginPath, adminDeniedPath) {
    if (!requireLogin(loginPath || 'login.html')) return false;
    if (!isAdmin()) {
      window.location.href = adminDeniedPath || 'index.html';
      return false;
    }
    return true;
  }

  global.NexusAPI = {
    api,
    getToken,
    getUser,
    isAdmin,
    setSession,
    clearSession,
    requireLogin,
    requireAdmin,
    formatoGs,
    obtenerCarritoLocal,
    guardarCarritoLocal,
    syncCarritoDesdeApi,
    agregarAlCarritoApi,
    wireUserMenu
  };
})(window);
