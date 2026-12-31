export function mountDispatch(root, id, token) {
  const controller = new AbortController();
  const {signal} = controller;
  let timer;
  root.innerHTML = `
    <section style="max-width:36rem;margin:auto">
      <p role="status">Abriendo el reparto…</p>
      <div hidden>
        <button type="button" id="copy">Copiar enlace</button>
        <button type="button" id="share">Compartir</button>
        <a target="_blank" rel="noopener noreferrer">Abrir en otra pestaña</a>
        <input hidden readonly aria-label="Enlace privado" style="width:100%">
        <p id="position"></p>
        <iframe title="Vista del repartidor" style="border:0;width:100%;height:70vh" referrerpolicy="no-referrer"></iframe>
      </div>
    </section>`;
  const find = selector => root.querySelector(selector);
  const status = find('[role=status]'), frame = find('iframe'), position = find('#position');
  const share = find('#share'), field = find('input');
  async function rpc(name) {
    const response = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method:'POST',cache:'no-store',signal,redirect:'error',
      headers:{apikey:SUPABASE_KEY,Authorization:'Bearer ' + token,'Content-Type':'application/json'},
      body:JSON.stringify({p_id:id})
    });
    if (!response.ok) throw Error();
    return response.json();
  }
  async function locate() {
    if (signal.aborted) return;
    try {
      const data = await rpc('lc_dispatch_position');
      if (signal.aborted) return;
      if (!data) {
        frame.parentElement.hidden = true;
        frame.removeAttribute('src');
        status.textContent = 'El pedido se cerró o el enlace venció.';
        return;
      }
      position.textContent = data.state === 'salio' ? 'En camino · Sin ubicación reciente' : 'La ubicación es opcional desde el retiro.';
      if (data.point) {
        const {lat,lng,at} = data.point;
        const map = document.createElement('a');
        map.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lat + ',' + lng);
        map.target = '_blank';
        map.rel = 'noopener noreferrer';
        map.textContent = 'Ver última ubicación en Maps · ' + new Date(at).toLocaleTimeString('es-AR');
        position.replaceChildren(map);
      }
    } catch { position.textContent = 'No se pudo consultar la ubicación.'; }
    if (!signal.aborted) timer = setTimeout(locate,15000);
  }
  rpc('lc_delivery_issue').then(key => {
    if (signal.aborted) return;
    if (!/^[a-f0-9-]{72}$/.test(key)) throw Error();
    field.value = location.origin + '/delivery.html#' + key;
    find('a').href = frame.src = field.value;
    frame.parentElement.hidden = false;
    status.textContent = 'Enlace privado · Compartilo solo con el repartidor.';
    locate();
  }).catch(() => { status.textContent = 'No se pudo abrir el reparto. Revisá el permiso de la cuenta y el estado del pedido.'; });
  share.hidden = !navigator.share;
  share.onclick = async () => {
    try { await navigator.share({title:'La Colorada · #' + id,url:field.value}); }
    catch(e) { if (e.name !== 'AbortError') status.textContent = 'Usá Copiar enlace.'; }
  };
  find('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(field.value); status.textContent = 'Enlace copiado'; }
    catch { field.hidden = false; field.select(); status.textContent = 'Copiá el enlace seleccionado.'; }
  };
  return {destroy:() => { controller.abort(); clearTimeout(timer); }};
}
