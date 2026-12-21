import { historyFor } from './web-history.js';

const start = '2026-12-17';
const zone = 'America/Argentina/Buenos_Aires';
const civil = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const clock = new Intl.DateTimeFormat('es-AR', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dayName = new Intl.DateTimeFormat('es-AR', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const reference = id => ('WEB-' + id.slice(0, 4) + '-' + id.slice(4, 8)).toUpperCase();
const normalize = s => s.toUpperCase().replace(/[-\s]/g, '');
const step = 86400000;
const shift = (date, n) => new Date(Date.parse(date) + n * step).toISOString().slice(0, 10);
const validDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && shift(s, 0) === s;

export function cartRange(preset, today) {
  if (preset === 'week') {
    const to = shift(today, -(new Date(today).getUTCDay() || 7));
    return { from: shift(to, -6), to };
  }
  return { from: shift(today, 1 - Number(preset)), to: today };
}

export function summarizeCarts(rows, admin) {
  const totals = { count: rows.length, amount: rows.reduce((sum, row) => sum + row.total, 0) };
  if (!admin) return totals;
  const phones = rows.map(row => row.celular).filter(Boolean);
  const repeat = rows.filter(row => row.history.kind === 'delivered');
  return { ...totals, phones: new Set(phones).size, missing: rows.length - phones.length,
    repeat: repeat.length, same: repeat.filter(row => row.history.match === 'same').length };
}

// A new cart can shift subsequent offsets. Restart once rather than publish a partial total.
export async function readCartRange(load, retry = true) {
  const rows = new Map();
  let first;
  for (;;) {
    const page = await load(rows.size);
    if (!first) first = page;
    if (!Array.isArray(page.orders) || typeof page.admin !== 'boolean' || page.admin !== first.admin ||
        !Number.isSafeInteger(page.total) || page.total < 0) throw Error('Invalid response');
    if (page.total !== first.total || page.orders.some(row => rows.has(row.id))) {
      if (retry) return readCartRange(load, false);
      throw Error('Range changed');
    }
    for (const row of page.orders) {
      if (!row.id || rows.has(row.id) || !Number.isSafeInteger(row.total) || row.total < 0 ||
          !Number.isFinite(Date.parse(row.creado_en)) || !Array.isArray(row.items)) throw Error('Invalid cart');
      rows.set(row.id, { ...row, history: page.admin ? historyFor(row) : {} });
    }
    if (page.nextOffset === null && rows.size === first.total) return { rows: [...rows.values()], admin: first.admin };
    if (!page.orders.length || page.nextOffset !== rows.size || rows.size >= first.total) throw Error('Incomplete range');
  }
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function card(row, admin, opened) {
  const box = el('article', null, 'ch-cart');
  const head = el('div', null, 'ch-head');
  head.append(el('time', clock.format(new Date(row.creado_en))), el('strong', reference(row.id)));
  if (admin) head.append(el('span', row.history.label, 'ch-tag'));
  head.append(el('strong', money.format(row.total), 'ch-amount'));
  const items = el('ul');
  for (const item of row.items) {
    items.append(el('li', item.cantidad + ' × ' + item.descripcion + ' · ' + money.format(item.cantidad * item.precio_unitario)));
  }
  box.append(head, items);
  if (!admin || !row.celular) return box;

  const { kind, match, previous } = row.history;
  const details = el('details');
  details.dataset.id = row.id;
  details.open = opened.has(row.id);
  const label = el('summary', 'Celular ···· ' + row.celular.slice(-4));
  if (match) {
    const destination = match === 'same' ? 'Misma dirección' : 'Dirección diferente';
    label.append(el('span', destination + (kind === 'web' ? ' · carrito anterior' : ' · última entrega'), 'ch-tag ch-' + match));
  }
  details.append(label, el('p', 'Celular ingresado · ' + row.celular), el('p', 'Este carrito · ' + (row.direccion || 'Sin dirección')));
  if (kind === 'shared') {
    details.append(el('p', 'Hay varias fichas con este celular. Se omiten los antecedentes.'));
  } else {
    if (kind === 'delivered') {
      const date = new Date(row.fecha_pedido).toLocaleDateString('es-AR', { timeZone: zone });
      details.append(el('p', 'Última entrega · ' + date + ' · ' + (previous || 'Sin dirección')));
    }
    if (kind === 'web') details.append(el('p', 'Carrito anterior · ' + (previous || 'Sin dirección')));
    if (row.carritos_previos) details.append(el('p', 'Carritos anteriores con este celular · ' + row.carritos_previos));
  }
  box.append(details);
  return box;
}

export function mountCartHistory(root, { token, onUnauthorized, initialRange }) {
  const view = el('div', null, 'ch-history');
  // Static layout only. Every value from the server is rendered using textContent.
  view.innerHTML = `
    <div class="ch-period">
      <div class="ch-presets" role="group" aria-label="Períodos rápidos">
        <button type="button" data-range="1">Hoy</button>
        <button type="button" data-range="7">Últimos 7 días</button>
        <button type="button" data-range="28">Últimos 28 días</button>
        <button type="button" data-range="week">Semana pasada</button>
      </div>
      <div class="ch-dates">
        <label>Desde<input type="date" name="desde" required></label>
        <label>Hasta<input type="date" name="hasta" required></label>
      </div>
    </div>
    <div class="ch-status" role="status"></div>
    <div class="ch-data" hidden>
      <div class="ch-totals"></div>
      <p class="ch-note"></p>
      <div class="ch-toolbar">
        <h3>Detalle de carritos</h3>
        <label>Buscar<input type="search" maxlength="25" autocomplete="off" placeholder="Referencia"></label>
        <label class="ch-admin" hidden>Antecedentes<select>
          <option value="">Todos</option><option value="delivered">Con entregas previas</option>
          <option value="same">Misma dirección</option><option value="different">Dirección diferente</option>
          <option value="web">Solo carritos web previos</option><option value="shared">Número compartido</option>
        </select></label>
      </div>
      <div class="ch-results" role="status"></div>
      <div class="ch-list"></div>
      <button type="button" class="ch-more" hidden>Ver más carritos</button>
    </div>`;
  root.replaceChildren(view);
  const $ = selector => view.querySelector(selector);
  const from = $('[name=desde]'), to = $('[name=hasta]'), find = $('[type=search]'), filter = $('select');
  const list = $('.ch-list'), totals = $('.ch-totals'), status = $('.ch-status');
  const buttons = [...view.querySelectorAll('[data-range]')];
  let today = civil.format(new Date());
  let preset = initialRange?.from && initialRange?.to ? null : '7';
  let controller, snapshot, debounce, limit = 30;

  function renderList() {
    if (!snapshot) return;
    const { rows, admin } = snapshot;
    const search = normalize(find.value);
    const matches = rows.filter(row => {
      const { kind, match } = row.history;
      const fits = !filter.value || kind === filter.value || (kind === 'delivered' && match === filter.value);
      return fits && (normalize(reference(row.id)).includes(search) || (admin && row.celular?.endsWith(search)));
    });
    const open = new Set([...list.querySelectorAll('details[open]')].map(d => d.dataset.id));
    const group = document.createDocumentFragment();
    let lastDay;
    for (const row of matches.slice(0, limit)) {
      const date = dayName.format(new Date(row.creado_en));
      if (date !== lastDay) group.append(el('h4', date));
      lastDay = date;
      group.append(card(row, admin, open));
    }
    if (!matches.length) group.append(el('p', rows.length ? 'Sin coincidencias para estos filtros.' :
      'No se registraron carritos en las fechas con medición.', 'ch-empty'));
    list.replaceChildren(group);
    $('.ch-results').textContent = filter.value || search ?
      matches.length + ' de ' + rows.length + ' carritos · Los totales corresponden a todo el período.' : '';
    $('.ch-more').hidden = matches.length <= limit;
  }

  function renderSummary() {
    const { rows, admin } = snapshot;
    const n = summarizeCarts(rows, admin);
    const stats = [['Carritos guardados', n.count, 'Al tocar «Enviar por WhatsApp»']];
    if (admin) stats.push(
      ['Celulares distintos', n.phones, (n.count - n.missing) + ' de ' + n.count + ' carritos con celular'],
      ['Sin celular', n.missing, 'Carritos sin número registrado']);
    stats.push(['Valor de carritos', money.format(n.amount), 'Importe antes de confirmar']);
    totals.replaceChildren(...stats.map(([name, number, help]) => {
      const tile = el('div');
      tile.append(el('b', name), el('strong', number), el('small', help));
      return tile;
    }));
    $('.ch-note').textContent = 'WhatsApp sigue siendo el canal de confirmación.' +
      (admin ? ' Un celular puede corresponder a más de una persona. Carritos con entregas previas · ' +
        n.repeat + '. Con la misma dirección de entrega · ' + n.same + '.' : '');
    $('.ch-admin').hidden = !admin;
    if (!admin) filter.value = '';
    find.placeholder = admin ? 'Referencia o últimos 4 dígitos' : 'Referencia web';
    $('.ch-data').hidden = false;
    renderList();
  }

  function clear() {
    snapshot = null;
    list.replaceChildren();
    totals.replaceChildren();
    $('.ch-note').textContent = $('.ch-results').textContent = '';
    $('.ch-data').hidden = true;
  }

  async function request() {
    if (!token || controller) return;
    const first = from.value, last = to.value;
    if (!validDate(first) || !validDate(last)) { status.textContent = 'Completá ambas fechas.'; return; }
    if (last < first) { status.textContent = 'La fecha final debe ser igual o posterior al inicio.'; return; }
    if (last > today) { status.textContent = 'La fecha final no puede ser posterior a hoy.'; return; }
    if ((Date.parse(last) - Date.parse(first)) / step >= 366) { status.textContent = 'Elegí hasta 366 días por vez.'; return; }
    if (last < start) { status.textContent = 'Sin medición. Los carritos se registran desde el 17/12/2026.'; return; }
    const params = new URLSearchParams({ desde: first < start ? start : first, hasta: last });
    controller = new AbortController();
    const signal = controller.signal;
    if (!snapshot) status.textContent = 'Consultando carritos…';
    try {
      const result = await readCartRange(async offset => {
        if (offset) params.set('offset', String(offset));
        else params.delete('offset');
        const res = await fetch(SUPABASE_URL + '/functions/v1/la-colorada-pedidos-web?' + params, {
          headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          cache: 'no-store', redirect: 'error', credentials: 'omit',
        });
        if (res.status === 401 || res.status === 403) throw Object.assign(Error('Access'), { status: res.status });
        if (!res.ok) throw Error('Unavailable');
        return res.json();
      });
      if (signal.aborted) return;
      snapshot = result;
      renderSummary();
      status.textContent = (first <= start ? 'Medición parcial desde el 17/12/2026. ' : '') +
        (last === today ? 'Hoy en curso · ' : '') + 'Actualizado a las ' + clock.format(new Date()) + ' · Argentina';
    } catch (error) {
      if (signal.aborted) return;
      clear();
      if (error.status === 401 || error.status === 403) { destroy(); onUnauthorized(error.status); return; }
      status.textContent = 'No se pudo cargar el período completo. ';
      const retry = el('button', 'Reintentar');
      retry.type = 'button';
      retry.addEventListener('click', request);
      status.append(retry);
    } finally {
      if (!signal.aborted) controller = null;
    }
  }

  function choose(key, range) {
    if (!token) return;
    clearTimeout(debounce);
    controller?.abort();
    controller = null;
    clear();
    status.textContent = '';
    limit = 30;
    preset = key;
    today = civil.format(new Date());
    from.max = to.max = today;
    if (key) range = cartRange(key, today);
    if (range) { from.value = range.from; to.value = range.to; }
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.range === key));
    if (range) request();
    else debounce = setTimeout(request, 280);
  }

  function tick() {
    if (!token || document.hidden || controller) return;
    const date = civil.format(new Date());
    if (date !== today) {
      today = from.max = to.max = date;
      if (preset) return choose(preset);
    }
    if (to.value === today) request();
  }

  function destroy() {
    token = null;
    clearTimeout(debounce);
    clearInterval(timer);
    controller?.abort();
    document.removeEventListener('visibilitychange', tick);
    find.value = filter.value = '';
    clear();
    status.textContent = '';
    view.remove();
  }
  function getRange() {
    const a = from.value, b = to.value;
    if (!token || !validDate(a) || !validDate(b) || a > b || b > today ||
        (Date.parse(b) - Date.parse(a)) / step >= 366) return null;
    return { from: a, to: b };
  }
  for (const b of buttons) b.addEventListener('click', () => choose(b.dataset.range));
  for (const input of [from, to]) input.addEventListener('change', () => choose(null));
  function narrow() { limit = 30; renderList(); }
  find.addEventListener('input', narrow);
  filter.addEventListener('change', narrow);
  $('.ch-more').addEventListener('click', () => { limit += 30; renderList(); });
  document.addEventListener('visibilitychange', tick);
  const timer = setInterval(tick, 30000);
  choose(preset, initialRange);
  return { destroy, refresh: request, getRange };
}
