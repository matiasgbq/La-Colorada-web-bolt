import { mountJourneyDemo } from './recorrido.js';
import { mountDispatch } from './dispatch.js';
import { historyUrl, metricsUrl, startGoogle, takeGoogleCode } from './history-google.js';
import { mountLocalHistory } from './local-history.js';
import { mountCartHistory } from './cart-history.js';
import { mountMetrics } from './metricas.js';

const $ = id => document.getElementById(id);
const paths = { local: '/pedidos-web.html#local', web: '/pedidos-web.html', metrics: '/metricas.html' };
const published = [historyUrl, metricsUrl].includes(location.origin + location.pathname);
const start = new URL(location.href);
const dispatchId = () => /^#delivery-([1-9][0-9]*)$/.exec(location.hash)?.[1];
const route = () => location.pathname === paths.metrics ? 'metrics' :
  dispatchId() ? 'delivery' : location.hash === '#local' ? 'local' : 'web';
let view = route(), mounted, auth, timer, pending, revision = 0;
let range;

$('panel').innerHTML = `
  <div class="panel-tools">
    <nav id="hist-nav" class="panel-switch" aria-label="Historial">
      <a href="/pedidos-web.html#local" data-page="local">Pedidos del local</a>
      <a href="/pedidos-web.html" data-page="web">Carritos web</a>
    </nav>
    <span id="sync-note" role="status"></span>
    <button id="exit" type="button" hidden>Cerrar sesión</button>
  </div>
  <p id="panel-message" role="status"></p>
  <section id="gate" hidden>
    <h2 id="gate-title"></h2>
    <p id="gate-intro"></p>
    <button type="button" id="open-google">Continuar con Google</button>
    <small id="gate-note"></small>
    <details id="alternative">
      <summary>Usar correo y contraseña</summary>
      <form id="login" method="post">
        <label>Correo electrónico<input id="email" type="email" autocomplete="username" required></label>
        <label>Contraseña<input id="password" type="password" autocomplete="current-password" required></label>
        <button type="submit" id="enter">Entrar al historial</button>
      </form>
    </details>
  </section>
  <div id="contents"></div>`;

function cleanup() {
  revision++;
  pending?.abort();
  mounted?.destroy();
  mounted = null;
  $('contents').replaceChildren();
  $('login').reset();
  $('alternative').open = false;
  $('sync-note').textContent = '';
}

function signOut(message) {
  const token = auth?.token;
  auth = range = null;
  clearTimeout(timer);
  render(message);
  if (token) fetch(SUPABASE_URL + '/auth/v1/logout?scope=local', {
    method:'POST', headers:{ apikey:SUPABASE_KEY, Authorization:'Bearer ' + token }, redirect:'error',
  }).catch(() => {});
}

function render(message = '') {
  cleanup();
  const metrics = view === 'metrics';
  $('page-title').textContent = metrics ? 'Métricas web' : view === 'delivery' ? 'Delivery · #' + dispatchId() : 'Historial';
  document.title = $('page-title').textContent + ' | La Colorada';
  $('hist-nav').hidden = metrics;
  $('exit').hidden = !auth;
  $('panel-message').textContent = message;
  for (const a of document.querySelectorAll('a[data-page]')) {
    const selected = a.closest('.central-nav') && !metrics ? 'local' : view;
    if (a.dataset.page === selected) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  $('open-google').disabled = $('enter').disabled = false;
  $('gate').hidden = true;
  if (!published) {
    $('panel-message').textContent = 'Vista previa sin conexión a datos privados.';
    if (metrics) mountJourneyDemo($('contents'));
    return;
  }
  const root = $('contents');
  if (view === 'local') {
    mounted = mountLocalHistory(root);
    return;
  }
  if (!auth) {
    $('gate').hidden = false;
    $('alternative').hidden = metrics;
    $('gate-title').textContent = metrics ? 'Ver las métricas de la web' : 'Ver los carritos guardados';
    $('gate-intro').textContent = metrics
      ? 'Al entrar se cargan las visitas, los clics a WhatsApp y los carritos de la Central.'
      : 'Consultá los últimos siete días o elegí dos fechas. Cada registro corresponde a un carrito guardado al tocar «Enviar por WhatsApp».';
    $('gate-note').textContent = metrics
      ? 'Solo para administración. Google pide acceso de lectura a Analytics y Search Console.'
      : 'Solo para el equipo. La confirmación del pedido sigue por WhatsApp.';
    if (view === 'delivery') {
      $('gate-title').textContent = 'Preparar el reparto';
      $('gate-intro').textContent = 'Ingresá con tu cuenta del local para generar el enlace.';
      $('gate-note').textContent = 'El repartidor no necesita una cuenta.';
      $('enter').textContent = 'Entrar';
    }
    return;
  }
  const onUnauthorized = status => {
    if (status === 403 && view === 'metrics') {
      $('panel-message').textContent = 'Tu cuenta puede consultar el historial si está habilitada. Las métricas requieren acceso de administración.';
      return;
    }
    signOut(status === 403 ? 'Esta cuenta no tiene acceso al historial.' : 'La sesión venció. Volvé a ingresar.');
  };
  if (view === 'delivery') {
    mounted = mountDispatch(root, dispatchId(), auth.token);
  } else if (metrics) {
    mounted = mountMetrics(root, {
      session: auth, onUnauthorized,
      onStatus: text => { $('sync-note').textContent = text; },
      openHistory: selected => navigate('web', selected),
      authorize: () => google('metrics'),
    });
  } else {
    mounted = mountCartHistory(root, { token:auth.token, onUnauthorized, initialRange:range });
  }
}

function navigate(next, dates) {
  if (next === view && !dates) return;
  if (view === 'web') range = mounted?.getRange?.() ?? range;
  if (dates) range = dates;
  view = next;
  history.pushState(null, '', paths[next]);
  render();
  window.scrollTo(0, 0);
}
document.addEventListener('click', event => {
  const link = event.target.closest('a[data-page]');
  if (!link || !(link.dataset.page in paths) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
  event.preventDefault();
  navigate(link.dataset.page);
});
window.addEventListener('popstate', () => { view = route(); render(); });

async function google(kind) {
  if (!published || $('open-google').disabled) return;
  const mine = revision;
  $('open-google').disabled = $('enter').disabled = true;
  $('password').value = '';
  $('panel-message').textContent = 'Abriendo Google…';
  try {
    if (view === 'delivery') sessionStorage.setItem('lc.dispatch', location.hash);
    else sessionStorage.removeItem('lc.dispatch');
    const link = await startGoogle(SUPABASE_URL, sessionStorage, kind);
    if (revision === mine) location.assign(link);
  } catch {
    if (revision === mine) render('No se pudo abrir Google. Probá en Chrome o Safari.');
  }
}

async function login(grant, credentials, reports) {
  if (!published || auth) return;
  const mine = ++revision;
  $('open-google').disabled = $('enter').disabled = true;
  $('password').value = '';
  $('panel-message').textContent = 'Verificando acceso…';
  pending = new AbortController();
  try {
    const result = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=' + grant, {
      method:'POST', body:JSON.stringify(credentials), cache:'no-store', redirect:'error', credentials:'omit',
      headers:{ apikey:SUPABASE_KEY, 'Content-Type':'application/json' },
      signal:AbortSignal.any([pending.signal, AbortSignal.timeout(12000)]),
    });
    if (!result.ok) throw Error();
    const data = await result.json();
    if (mine !== revision) return;
    if (!data.access_token || !Number.isFinite(data.expires_in) || data.expires_in <= 0) throw Error();
    auth = { token:data.access_token, google:reports ? data.provider_token : null };
    timer = setTimeout(() => signOut('La sesión venció. Volvé a ingresar.'), data.expires_in * 1000);
    render();
  } catch {
    if (mine === revision) {
      render('No se pudo iniciar sesión. Verificá tu cuenta y la conexión.');
      $('alternative').open = grant === 'password';
    }
  }
}
$('open-google').addEventListener('click', () => google(view === 'metrics' ? 'metrics' : 'history'));
$('login').addEventListener('submit', event => {
  event.preventDefault();
  if (['web','delivery'].includes(view) && !$('enter').disabled) {
    login('password', { email:$('email').value.trim(), password:$('password').value }, false);
  }
});
$('exit').addEventListener('click', () => signOut());
window.addEventListener('pagehide', () => {
  clearTimeout(timer);
  auth = range = null;
  cleanup();
  $('exit').hidden = true;
});
window.addEventListener('pageshow', event => { if (event.persisted) render(); });

if (published && (start.search || (start.hash && start.hash !== '#local' && !dispatchId()))) {
  // Consume the PKCE code exactly once and remove it before any requests for data.
  history.replaceState(null, '', start.pathname);
  view = route();
  let exchange;
  try { exchange = takeGoogleCode(start, sessionStorage); } catch { /* invalid return */ }
  if (exchange) {
    const back = sessionStorage.getItem('lc.dispatch');
    sessionStorage.removeItem('lc.dispatch');
    if (view === 'web' && /^#delivery-[1-9][0-9]*$/.test(back)) {
      history.replaceState(null, '', start.pathname + back);
      view = route();
    }
    $('hist-nav').hidden = view === 'metrics';
    login('pkce', exchange.credentials ?? exchange, exchange.googleReports === true);
  } else render('No se completó el ingreso. Volvé a entrar con tu cuenta.');
} else render();
