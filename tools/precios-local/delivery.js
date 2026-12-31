const root = document.querySelector('#order');
const key = location.hash.slice(1);
const money = new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0});
let busy = false;
let timer, queued;
function add(parent,tag,text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
let stopSharing = () => {};
function mountPosition() {
  if (window.self !== window.top || !navigator.geolocation) return;
  const panel = add(root,'section','');
  add(panel,'strong','Ubicación opcional');
  add(panel,'small',' Solo el equipo del local ve el último punto. Dejá esta página visible. Al detener o entregar se borra la ubicación.');
  const status = add(panel,'p','Sin compartir');
  const toggle = add(panel,'button','Compartir mi ubicación');
  let run = 0, timeout, sharing = false;
  let sending = Promise.resolve();
  function ping(lat,lng,gen) {
    sending = sending.catch(() => {}).then(async () => {
      if (lat !== null && gen !== run) return false;
      const result = await fetch(SUPABASE_URL + '/rest/v1/rpc/lc_rider_ping', {
        method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000),
        headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({p_key:key,lat,lng}),keepalive:lat===null
      });
      if (!result.ok) throw Error();
      return result.json();
    });
    return sending;
  }
  stopSharing = (msg='Se detuvo el envío de ubicación.') => {
    if (!sharing) return;
    const gen = ++run;
    sharing = false;
    clearTimeout(timeout);
    toggle.textContent = 'Compartir mi ubicación';
    status.textContent = msg;
    ping(null,null,gen).catch(() => {
      if (gen === run) status.textContent = msg + ' Sin conexión para borrar el último punto. Deja de mostrarse en 90 segundos.';
    });
  };
  function sample(gen) {
    if (gen !== run) return;
    navigator.geolocation.getCurrentPosition(async ({coords}) => {
      if (gen !== run) return;
      try {
        const ok = await ping(coords.latitude,coords.longitude,gen);
        if (gen !== run) return;
        if (!ok) return stopSharing('El reparto ya no está activo.');
        status.textContent = 'Compartiendo con el local · ' + new Date().toLocaleTimeString('es-AR');
        timeout = setTimeout(() => sample(gen),15000);
      } catch { if (gen === run) stopSharing('Se interrumpió el envío. Revisá la conexión.'); }
    }, error => {
      if (gen === run) stopSharing(error.code === 1 ? 'Permiso de ubicación denegado.' : 'Sin señal de ubicación. Podés volver a intentar.');
    },{enableHighAccuracy:true,timeout:15000,maximumAge:5000});
  }
  toggle.onclick = () => {
    if (sharing) return stopSharing();
    sharing = true;
    toggle.textContent = 'Dejar de compartir';
    status.textContent = 'Buscando ubicación…';
    sample(++run);
  };
}
window.addEventListener('pagehide', () => stopSharing());
function show(order) {
  stopSharing();
  root.replaceChildren();
  if (!order) {
    add(root,'h1','Enlace no disponible');
    add(root,'p','El pedido se cerró o el enlace venció o fue reemplazado. Consultá al local.');
    return;
  }
  if (order.estado === 'entregado') {
    add(root,'h1','Pedido #' + order.id + ' entregado');
    add(root,'p','La Central registró la entrega.');
    return;
  }
  const waiting = ['recibido','en_preparacion'].includes(order.estado);
  const ready = order.estado === 'listo';
  const card = add(root,'section','');
  add(card,'strong','#' + order.id + (waiting ? ' · En preparación' : ready ? ' · Listo para retirar' : ' · En camino'));
  add(card,'h1',order.direccion);
  add(card,'p',order.cliente);
  add(card,'small',order.horario || 'Sin horario indicado');
  if (order.notas) add(card,'p',order.notas);
  const route = new URL(deliveryMapsLink(order.direccion));
  route.searchParams.delete('origin'); // Maps uses the rider’s current location.
  const maps = add(card,'a','Abrir en Google Maps ↗');
  maps.href = route.href;
  maps.target = '_blank';
  maps.rel = 'noopener noreferrer';
  const contact = order.telefono || order.cliente.match(/\+?\d[\d ().-]{8,}\d/)?.[0];
  const digits = contact?.replace(/[^0-9]/g,'');
  if (digits && digits.length >= 10 && digits.length <= 15) {
    add(card,'a','Llamar · ' + contact).href = 'tel:' + (contact.startsWith('+')?'+':'') + digits;
  }
  const detail = add(root,'section','');
  add(detail,'strong','Total · ' + money.format(order.total));
  add(detail,'p',order.pago || 'Pago sin definir · consultar al local');
  const list = add(detail,'ul','');
  for (const item of order.items || []) {
    add(list,'li',item.cantidad + ' × ' + item.descripcion + (item.notas ? ' · ' + item.notas : ''));
  }
  if (order.estado === 'salio') mountPosition();
  const footer = add(root,'footer','');
  const pickup = waiting || ready;
  add(footer,'small',pickup ? 'Al recibirlo, la Central lo verá como “Salió”.' : 'Confirmá cuando lo reciba el cliente.');
  const button = add(footer,'button',pickup ? 'Lo retiré' : 'Entregué');
  button.onclick = () => {
    if (confirm(pickup ? '¿Ya retiraste el pedido #' + order.id + '?' : '¿El cliente ya recibió el pedido #' + order.id + '?')) {
      if (!pickup) stopSharing();
      refresh(pickup ? 'salio' : 'entregado');
    }
  };
}
async function refresh(next = null) {
  if (busy) {
    if (next) queued = next;
    return;
  }
  if (!/^[a-f0-9-]{72}$/.test(key)) return show(null);
  clearTimeout(timer);
  timer = null;
  if (next) root.querySelectorAll('button').forEach(b => b.disabled = true);
  busy = true;
  try {
    const res = await fetch(SUPABASE_URL + '/rest/v1/rpc/lc_delivery', {
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(12000),
      headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({p_key:key,p_next:next}),
    });
    if (!res.ok) throw Error();
    const order = await res.json();
    show(order);
    if (['recibido','en_preparacion','listo'].includes(order?.estado)) {
      timer = setTimeout(() => refresh(), 5000);
    }
  } catch {
    stopSharing();
    root.textContent = 'No pudimos comprobar el estado. Verificá la conexión.';
    add(root,'button','Consultar de nuevo').onclick = () => refresh();
  } finally {
    busy = false;
    if (queued) {
      const action = queued;
      queued = null;
      refresh(action);
    }
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && timer && !busy) refresh();
});
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
window.addEventListener('hashchange', () => location.reload());
refresh();
