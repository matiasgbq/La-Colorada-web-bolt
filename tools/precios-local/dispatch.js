export function mountDispatch(root, id, token) {
  const controller = new AbortController();
  root.innerHTML = `
    <section style="max-width:32rem;margin:1rem auto">
      <h2>Compartir con el repartidor</h2>
      <p>Confirmá la dirección y el teléfono en la Central. Cada enlace dura 4 horas y reemplaza al anterior. Cualquiera con el enlace puede actualizar este reparto.</p>
      <button type="button" id="issue">Generar enlace</button>
      <p role="status"></p>
      <div hidden>
        <input readonly aria-label="Enlace privado" style="width:100%">
        <button type="button" id="copy">Copiar enlace</button>
        <button type="button" id="share">Compartir</button>
      </div>
    </section>`;
  const find = selector => root.querySelector(selector);
  const issue = find('#issue'), field = find('input'), status = find('[role=status]');
  const share = find('#share'), box = field.parentElement;
  issue.onclick = async () => {
    if (field.value && !confirm('¿Invalidar el enlace anterior?')) return;
    issue.disabled = true;
    box.hidden = true;
    status.textContent = 'Generando…';
    try {
      const res = await fetch(SUPABASE_URL + '/rest/v1/rpc/lc_delivery_issue', {
        method:'POST', cache:'no-store', signal:controller.signal,
        headers:{apikey:SUPABASE_KEY, Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
        body:JSON.stringify({p_id:id}),
      });
      if (!res.ok) throw Error();
      const key = await res.json();
      if (!/^[a-f0-9-]{72}$/.test(key)) throw Error();
      field.value = location.origin + '/delivery.html#' + key;
      status.textContent = 'Enlace privado del pedido #' + id;
      issue.textContent = 'Reemplazar enlace';
      box.hidden = false;
    } catch {
      status.textContent = 'No se pudo generar. Revisá tu acceso y que el pedido esté listo o en camino.';
    } finally { issue.disabled = false; }
  };
  share.hidden = !navigator.share;
  share.onclick = async () => {
    try { await navigator.share({title:'La Colorada · #' + id, url:field.value}); }
    catch (e) { if (e.name !== 'AbortError') status.textContent = 'Usá Copiar enlace.'; }
  };
  find('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(field.value); status.textContent = 'Enlace copiado'; }
    catch { field.select(); status.textContent = 'Copiá el enlace seleccionado.'; }
  };
  return {destroy:() => controller.abort()};
}
