import { historyFor } from './web-history.js';
import { historyUrl, startGoogle, takeGoogleCode } from './history-google.js';
const $ = id => document.getElementById(id);
const api = SUPABASE_URL + '/functions/v1/la-colorada-pedidos-web';
const isCentral = location.origin + location.pathname === historyUrl;
const zone = 'America/Argentina/Buenos_Aires';
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const hourFormat = new Intl.DateTimeFormat('es-AR', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
let admin = false;
const reference = id => ('WEB-' + id.slice(0, 4) + '-' + id.slice(4, 8)).toUpperCase();
const normalize = s => s.toUpperCase().replace(/[-\s]/g, '');
let token = null;
let rows = null;
let generation = 0;
let busy = false;
let expiry;
let today = dateFormat.format(new Date());

function node(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function card(order) {
  const box = document.createElement('article');
  const top = node('div', '', 'card-top');
  const ref = reference(order.id);
  top.append(node('h3', ref), node('time', hourFormat.format(new Date(order.creado_en))));
  if (admin) top.append(node('span', order.history.label, 'tag ' + (order.history.kind || '')));
  top.append(node('strong', ars.format(order.total)));
  const items = document.createElement('ul');
  for (const line of order.items) {
    items.append(node('li', line.cantidad + ' × ' + line.descripcion + ' · ' + ars.format(line.cantidad * line.precio_unitario)));
  }
  box.append(top, items);
  if (!admin || !order.celular) return box;

  const { kind, previous, match } = order.history;
  const details = document.createElement('details');
  details.dataset.id = order.id;
  const summary = node('summary', 'Celular ···· ' + order.celular.slice(-4));
  if (match) {
    const label = match === 'same' ? 'Misma dirección' : 'Dirección diferente';
    summary.append(node('span', label + (kind === 'web' ? ' · carrito web' : ' · pedido entregado'), 'tag ' + match));
  }
  details.append(summary, node('p', 'Celular ingresado · ' + order.celular),
    node('p', 'Este carrito · ' + (order.direccion || 'Sin dirección')));
  if (kind === 'shared') {
    details.append(node('p', 'Hay varias fichas con este número. Se omiten los antecedentes.'));
  } else {
    if (kind === 'delivered') {
      const date = new Date(order.fecha_pedido).toLocaleDateString('es-AR', { timeZone: zone });
      details.append(node('p', 'Último pedido entregado · ' + date + ' · ' + (previous || 'Sin dirección')));
    }
    if (kind === 'web') details.append(node('p', 'Carrito web anterior · ' + (previous || 'Sin dirección')));
    if (order.carritos_previos) details.append(node('p', 'Carritos web anteriores con este celular · ' + order.carritos_previos));
  }
  box.append(details);
  return box;
}

function renderCards() {
  if (!rows) return;
  const find = normalize($('find').value);
  const filter = $('filter').value;
  const matches = rows.filter(row => {
    const { kind, match } = row.history;
    const fits = !filter || kind === filter || (kind === 'delivered' && match === filter);
    return fits && (normalize(reference(row.id)).includes(find) || (admin && row.celular?.endsWith(find)));
  });
  const expanded = new Set([...$('cards').querySelectorAll('details[open]')].map(d => d.dataset.id));
  $('cards').replaceChildren(...matches.map(card));
  for (const d of $('cards').querySelectorAll('details')) d.open = expanded.has(d.dataset.id);
  if (!matches.length) $('cards').append(node('p', rows.length
    ? 'No hay coincidencias para estos filtros.' : 'Todavía no hay carritos registrados para este día.'));
}

function render() {
  rows = rows.map(order => ({ ...order, history: admin ? historyFor(order) : {} }));
  $('filter-label').hidden = !admin;
  $('find').placeholder = admin ? 'Ref. o últimos 4' : 'Referencia web';
  if (!admin) $('filter').value = '';
  $('definition').hidden = !admin || !rows.length;
  const summary = $('summary');
  summary.replaceChildren();
  const counts = [['Carritos web', rows.length]];
  if (admin) {
    const repeats = rows.filter(r => r.history.kind === 'delivered');
    counts.push(['Con celular', rows.filter(r => r.celular).length], ['Con entregas previas', repeats.length],
      ['Misma dirección de entrega', repeats.filter(r => r.history.match === 'same').length]);
  }
  for (const [label, value] of counts) {
    const stat = node('div', label);
    stat.append(node('strong', value));
    summary.append(stat);
  }
  renderCards();
}

function clearData() {
  rows = null;
  $('definition').hidden = true;
  for (const id of ['cards', 'summary', 'updated']) $(id).replaceChildren();
}

function signOut(message = '') {
  generation++;
  token = null;
  admin = false;
  busy = false;
  clearTimeout(expiry);
  clearData();
  $('inbox').hidden = $('logout').hidden = $('filter-label').hidden = true;
  $('find').placeholder = 'Referencia web';
  $('access').hidden = $('enter').disabled = $('google').disabled = false;
  $('alternative').open = false;
  $('find').value = $('filter').value = '';
  $('login').reset();
  $('message').textContent = message;
}

async function request() {
  if (!token || busy || !$('day').value) return;
  const current = ++generation;
  const day = $('day').value;
  busy = true;
  $('refresh-web').disabled = $('day').disabled = true;
  try {
    const res = await fetch(api + '?dia=' + day, {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    if (current !== generation) return;
    if (res.status === 401 || res.status === 403) return signOut(res.status === 403
      ? 'Tu cuenta no tiene acceso al historial.' : 'Iniciá sesión nuevamente.');
    if (!res.ok) throw Error();
    const data = await res.json();
    if (current !== generation) return;
    if (!Array.isArray(data.orders) || typeof data.admin !== 'boolean') throw Error();
    rows = data.orders;
    admin = data.admin;
    $('updated').textContent = 'Actualizado a las ' + hourFormat.format(new Date()) + ' · Hora argentina';
    $('message').textContent = '';
    render();
  } catch {
    if (current !== generation) return;
    clearData();
    $('message').textContent = 'No pudimos cargar el historial. Volvé a actualizar.';
  } finally {
    if (current === generation) {
      busy = false;
      $('refresh-web').disabled = $('day').disabled = false;
    }
  }
}

async function login(grant, credentials) {
  const current = ++generation;
  $('password').value = '';
  $('google').disabled = $('enter').disabled = true;
  $('message').textContent = 'Verificando acceso…';
  try {
    const res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=' + grant, {
      method: 'POST', body: JSON.stringify(credentials),
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (current !== generation) return;
    if (!data.access_token || !Number.isFinite(data.expires_in) || data.expires_in <= 0) throw Error();
    token = data.access_token;
    expiry = setTimeout(() => signOut('La sesión venció. Volvé a ingresar.'), data.expires_in * 1000);
    $('access').hidden = true;
    $('logout').hidden = $('inbox').hidden = false;
    $('day').value = today = dateFormat.format(new Date());
    await request();
  } catch {
    if (current === generation) {
      signOut('No se pudo iniciar sesión. Verificá tu cuenta y la conexión.');
      $('alternative').open = grant === 'password';
    }
  }
}

$('login').addEventListener('submit', event => {
  event.preventDefault();
  if (token || $('enter').disabled || !isCentral) return;
  login('password', { email: $('email').value.trim(), password: $('password').value });
});
$('google').addEventListener('click', async () => {
  if (!isCentral || token || $('google').disabled) return;
  $('google').disabled = $('enter').disabled = true;
  $('password').value = '';
  $('message').textContent = 'Abriendo Google…';
  try {
    location.assign(await startGoogle(SUPABASE_URL, sessionStorage));
  } catch {
    signOut('No pudimos abrir Google. Permití el almacenamiento de esta pestaña o usá correo y contraseña.');
  }
});
$('logout').addEventListener('click', () => {
  const active = token;
  signOut();
  if (active) fetch(SUPABASE_URL + '/auth/v1/logout?scope=local', {
    method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + active },
  }).catch(() => {});
});
$('refresh-web').addEventListener('click', () => request());
$('day').addEventListener('change', () => {
  clearData();
  if (!$('day').value) $('day').value = today;
  request();
});
$('filter').addEventListener('change', renderCards);
$('find').addEventListener('input', renderCards);
function refresh() {
  if (!token || document.hidden || busy) return;
  const next = dateFormat.format(new Date());
  if (next !== today && $('day').value === today) { $('day').value = next; clearData(); }
  today = next;
  if ($('day').value === today) request();
}
if (isCentral) {
  window.addEventListener('pagehide', () => signOut());
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 30000);
  const url = new URL(location.href);
  if (url.search || url.hash) history.replaceState(null, '', url.pathname);
  if (url.searchParams.has('code') || url.searchParams.has('error') || url.searchParams.has('error_code') || url.hash) {
    try {
      const credentials = takeGoogleCode(url, sessionStorage);
      if (credentials) login('pkce', credentials);
      else signOut('No se completó el ingreso. Volvé a elegir tu cuenta de Google.');
    } catch {
      signOut('Volvé a iniciar sesión con Google en esta pestaña.');
    }
  } else {
    $('google').disabled = $('enter').disabled = false;
  }
} else {
  $('access').hidden = true;
  $('message').textContent = 'Vista previa sin conexión al historial del local.';
}
