'use strict';
const $ = id => document.getElementById(id);
const api = SUPABASE_URL + '/functions/v1/la-colorada-pedidos-web';
const isCentral = location.origin === 'https://la-colorada-precios-local.vercel.app';
const zone = 'America/Argentina/Buenos_Aires';
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const hourFormat = new Intl.DateTimeFormat('es-AR', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const states = { pendiente: 'A verificar', whatsapp_recibido: 'WhatsApp recibido', sin_mensaje: 'Sin mensaje' };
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
  top.append(node('h3', ref), node('time', hourFormat.format(new Date(order.creado_en))),
    node('span', states[order.estado], 'tag ' + order.estado), node('strong', ars.format(order.total)));
  const items = document.createElement('ul');
  for (const line of order.items) {
    items.append(node('li', line.cantidad + ' × ' + line.descripcion + ' · ' + ars.format(line.cantidad * line.precio_unitario)));
  }
  const actions = node('div', '', 'actions');
  const buttons = order.estado === 'pendiente'
    ? [['whatsapp_recibido', 'Marcar WhatsApp recibido'], ['sin_mensaje', 'Sin mensaje']]
    : [['pendiente', 'Volver a verificar']];
  for (const [value, label] of buttons) {
    const button = node('button', label, value === 'whatsapp_recibido' ? '' : 'secondary');
    button.setAttribute('aria-label', label + ' · ' + ref);
    button.disabled = busy;
    button.addEventListener('click', () => request({ id: order.id, revision: order.revision, estado: value }));
    actions.append(button);
  }
  box.append(top, items, actions);
  return box;
}

function renderCards() {
  if (!rows) return;
  const find = normalize($('find').value);
  const filter = $('state').value;
  const matches = rows.filter(row => (!filter || row.estado === filter) && normalize(reference(row.id)).includes(find));
  $('cards').replaceChildren(...matches.map(card));
  if (!matches.length) $('cards').append(node('p', rows.length
    ? 'No hay coincidencias para estos filtros.' : 'Todavía no hay carritos registrados para este día.'));
}

function render() {
  const count = state => rows.filter(row => row.estado === state).length;
  const received = count('whatsapp_recibido');
  const summary = $('summary');
  $('definition').hidden = !rows.length;
  summary.replaceChildren();
  const rate = rows.length ? (100 * received / rows.length).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' %' : '—';
  for (const [label, value] of [['Carritos únicos', rows.length], ['A verificar', count('pendiente')],
    ['WhatsApp recibido', received + ' · ' + rate], ['Sin mensaje', count('sin_mensaje')]]) {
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
  busy = false;
  clearTimeout(expiry);
  clearData();
  $('inbox').hidden = $('logout').hidden = true;
  $('access').hidden = $('enter').disabled = false;
  $('find').value = $('state').value = '';
  $('login').reset();
  $('message').className = '';
  $('message').textContent = message;
}

async function request(change = null) {
  if (!token || busy || !$('day').value) return;
  const current = ++generation;
  const day = $('day').value;
  busy = true;
  $('message').className = '';
  $('refresh-web').disabled = $('day').disabled = true;
  for (const b of $('cards').querySelectorAll('button')) b.disabled = true;
  try {
    const res = await fetch(api + (change ? '' : '?dia=' + day), {
      method: change ? 'PATCH' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: change ? JSON.stringify(change) : undefined, cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    if (current !== generation) return;
    if (res.status === 401 || res.status === 403) return signOut(res.status === 403
      ? 'Tu cuenta no tiene acceso a esta bandeja.' : 'Iniciá sesión nuevamente.');
    if (res.status === 409) {
      clearData();
      $('message').textContent = 'Otro operador revisó este carrito. Actualizá antes de continuar.';
      return;
    }
    if (!res.ok) throw Error();
    const data = await res.json();
    if (current !== generation) return;
    if (change) {
      if (data.id !== change.id || data.estado !== change.estado || data.revision !== change.revision + 1) throw Error();
      rows = rows.map(row => row.id === change.id ? data : row);
      $('message').className = 'success';
      $('message').textContent = reference(data.id) + ' · ' + states[data.estado];
    } else {
      if (!Array.isArray(data)) throw Error();
      rows = data;
      $('updated').textContent = 'Actualizado a las ' + hourFormat.format(new Date()) + ' · Hora argentina';
      $('message').textContent = '';
    }
    render();
  } catch {
    if (current !== generation) return;
    clearData();
    $('message').textContent = change ? 'No pudimos verificar el cambio. Actualizá para comprobarlo.'
      : 'Sin datos verificados. No pudimos consultar la bandeja. Volvé a actualizar.';
  } finally {
    if (current === generation) {
      busy = false;
      $('refresh-web').disabled = $('day').disabled = false;
      for (const b of $('cards').querySelectorAll('button')) b.disabled = false;
    }
  }
}

$('login').addEventListener('submit', async event => {
  event.preventDefault();
  if (token || $('enter').disabled || !isCentral) return;
  const current = ++generation;
  const body = JSON.stringify({ email: $('email').value.trim(), password: $('password').value });
  $('password').value = '';
  $('enter').disabled = true;
  $('message').textContent = 'Verificando acceso…';
  try {
    const res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', body, headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      cache: 'no-store', signal: AbortSignal.timeout(10000),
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
    if (current === generation) signOut('No se pudo iniciar sesión. Verificá tu cuenta y la conexión.');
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
$('state').addEventListener('change', renderCards);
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
  $('enter').disabled = false;
} else {
  $('access').hidden = true;
  $('message').textContent = 'Vista previa sin conexión a la bandeja del local.';
}
