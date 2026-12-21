const labels = {
  recibido: 'Recibido', en_preparacion: 'Preparando', listo: 'Listo',
  salio: 'En camino', entregado: 'Entregado', cancelado: 'Cancelado',
};
const timeZone = 'America/Argentina/Buenos_Aires';
const date = new Intl.DateTimeFormat('es-AR', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' });
const time = new Intl.DateTimeFormat('es-AR', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const maxOrders = 200;
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function orderRow(order, events) {
  const row = node('article', null, 'history-row');
  const main = node('div', null, 'history-row-main');
  const delivery = order.horario_entrega ? ' · entrega ' + order.horario_entrega : '';
  main.append(node('strong', order.cliente), node('span', time.format(new Date(order.created_at)) + delivery));
  const right = node('div', null, 'history-row-right');
  right.append(node('span', labels[order.estado] ?? order.estado, 'history-state history-state-' + order.estado),
    node('strong', pesos.format(order.total)));
  row.append(main, right);
  if (events?.length) {
    const timeline = events.map(e => (labels[e.estado] ?? e.estado) + ' ' + time.format(new Date(e.created_at)));
    row.append(node('div', timeline.join(' → '), 'history-timeline'));
  }
  return row;
}

// Only request events for the visible history. Keep each URL short even for UUIDs.
async function loadTimelines(orders, options) {
  const byOrder = new Map();
  for (let offset = 0; offset < orders.length; offset += 100) {
    const ids = orders.slice(offset, offset + 100).map(order => order.id);
    const query = new URLSearchParams({
      select: 'pedido_id,estado,created_at', pedido_id: 'in.(' + ids.join(',') + ')',
      order: 'created_at.asc', limit: '1000',
    });
    const response = await fetch(SUPABASE_URL + '/rest/v1/la_colorada_pedido_eventos?' + query, {
      ...options, headers: { ...options.headers, Prefer: 'count=exact' },
    });
    if (!response.ok) throw Error();
    const events = await response.json();
    const total = Number(response.headers.get('content-range')?.split('/')[1]);
    if (!Array.isArray(events) || (Number.isFinite(total) && total > events.length)) throw Error();
    for (const event of events) {
      if (!byOrder.has(event.pedido_id)) byOrder.set(event.pedido_id, []);
      byOrder.get(event.pedido_id).push(event);
    }
  }
  return byOrder;
}

export function mountLocalHistory(root) {
  const section = node('section', null, 'history-section local-history');
  const label = node('label', 'Buscar por nombre o estado');
  const search = node('input');
  search.type = 'search';
  search.placeholder = 'Ej. Ana o entregado';
  search.autocomplete = 'off';
  label.append(search);
  search.disabled = true;
  const status = node('p');
  status.setAttribute('role', 'status');
  const list = node('div', null, 'history-simple-list');
  section.append(label, status, list);
  root.replaceChildren(section);

  let orders = [];
  let timelines = new Map();
  let loading = false;
  let destroyed = false;
  const controller = new AbortController();

  function render() {
    const term = normalize(search.value);
    const matches = orders.filter(o => !term || normalize(
      [o.cliente, labels[o.estado], o.estado].join(' ')
    ).includes(term));
    const count = term ? matches.length + ' de ' + orders.length : orders.length;
    if (!orders.length) status.textContent = 'Todavía no hay pedidos del local.';
    else if (!matches.length) status.textContent = 'Sin coincidencias entre los últimos ' + orders.length + ' pedidos.';
    else status.textContent = count + (orders.length === 1 ? ' pedido' : ' pedidos') +
      ' · Hasta ' + maxOrders + ' recientes · Hora argentina';
    if (!timelines) status.textContent += ' · Historial de cambios no disponible.';
    list.replaceChildren();
    let lastDay;
    for (const order of matches) {
      const day = date.format(new Date(order.created_at));
      if (day !== lastDay) list.append(node('h3', day, 'history-day'));
      lastDay = day;
      list.append(orderRow(order, timelines?.get(order.id)));
    }
  }

  async function refresh() {
    if (destroyed || loading || document.hidden) return;
    loading = true;
    if (!orders.length) status.textContent = 'Buscando pedidos del local…';
    const options = {
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
      cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    };
    try {
      const response = await fetch(SUPABASE_URL + '/rest/v1/la_colorada_pedidos' +
        '?select=id,cliente,horario_entrega,estado,total,created_at&order=created_at.desc&limit=' + maxOrders, options);
      if (!response.ok) throw Error();
      const data = await response.json();
      if (destroyed) return;
      if (!Array.isArray(data)) throw Error();
      orders = data;
      search.disabled = !orders.length;
      timelines = new Map();
      render();
      timelines = await loadTimelines(orders, options).catch(() => null);
      if (!destroyed && orders.length) render();
    } catch {
      if (destroyed) return;
      orders = [];
      search.disabled = true;
      timelines = new Map();
      list.replaceChildren();
      status.textContent = 'No pudimos cargar los pedidos. Se reintentará al volver a esta pestaña.';
    } finally {
      loading = false;
    }
  }

  search.addEventListener('input', render);
  document.addEventListener('visibilitychange', refresh);
  refresh();
  return {
    refresh,
    destroy() {
      destroyed = true;
      controller.abort();
      document.removeEventListener('visibilitychange', refresh);
      search.removeEventListener('input', render);
      orders = [];
      timelines = null;
      root.replaceChildren();
    },
  };
}
