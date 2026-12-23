const channels = {manual:'Menú manual', voice:'Voz', text:'Texto', link:'Enlace compartido / IA'};
const steps = {
  iniciados:'Primer producto', revisados:'Revisión del pedido', clics:'Clic en WhatsApp',
  registrados:'Guardado en la web', vinculados:'Vinculado en la Central',
  aceptados:'Preparación o etapa posterior', entregados:'Entregado',
};
const fields = [...Object.keys(steps),'abandonados'];
const pct = (n,d) => d ? (n/d).toLocaleString('es-AR',{style:'percent',maximumFractionDigits:1}) : '—';
const shift = (date,n) => new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);

export function summarize(rows,from,to,channel='all') {
  if (!Array.isArray(rows)) return null;
  const sum = Object.fromEntries(fields.map(k => [k,0]));
  for (const row of rows) {
    if (!row || !Object.hasOwn(channels,row.origen) || !/^\d{4}-\d{2}-\d{2}$/.test(row.dia) ||
      fields.some(k => !Number.isSafeInteger(row[k]) || row[k]<0) ||
      Object.keys(steps).some((k,i,a) => i && row[k]>row[a[i-1]]) ||
      row.abandonados+row.clics>row.iniciados) return null;
    if (row.dia<from || row.dia>to || (channel!=='all' && channel!==row.origen)) continue;
    for (const k of fields) sum[k]+=row[k];
  }
  return {...sum, pendientes:sum.iniciados-sum.clics-sum.abandonados};
}

export function renderJourney(root,rows,today,demo=false) {
  if (!root.querySelector('select')) {
    root.innerHTML = `<section class="journey">
      <h2>Del carrito a la entrega</h2>
      ${demo?'<strong class="jr-demo">DEMO · Datos ficticios</strong>':''}
      <div class="jr-filters"><label>Inicio del carrito
      <select data-days><option value="1">Hoy</option><option value="7" selected>Últimos 7 días</option><option value="28">Últimos 28 días</option></select></label>
      <label>Primer producto agregado
      <select data-origin><option value="all">Todos los orígenes</option>
      ${Object.entries(channels).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label></div>
      <div data-summary aria-live="polite"></div>
      <details><summary>Cómo leer estos números</summary>
      <p>Se cuenta una vez cada carrito desde el primer producto. Vaciar o recargar inicia otro recorrido al volver a agregar. Un enlace puede venir de una IA o de una persona.</p>
      <p>El clic indica intención. Para seguir el pedido, copiá la referencia WEB del mensaje en Nuevo pedido. Solo se vinculan coincidencias únicas. La preparación o una etapa posterior sirve como señal de aceptación.</p>
      <p>Los porcentajes de las barras usan los inicios medidos. Los carritos recientes todavía pueden avanzar. Si faltan referencias o falló el registro, las entregas pueden quedar subestimadas.</p></details>
      </section>`;
  }
  const days=root.querySelector('[data-days]'), origin=root.querySelector('[data-origin]');
  const target=root.querySelector('[data-summary]');
  function draw() {
    const from=shift(today,1-Number(days.value));
    const s=summarize(rows,from,today,origin.value);
    const date=d=>new Date(d).toLocaleDateString('es-AR',{timeZone:'UTC',day:'numeric',month:'short'});
    target.innerHTML=`<p class="muted">${date(from)} – ${date(today)} · Hora argentina · Incluye hoy</p>`;
    if (!s?.iniciados) {
      target.innerHTML+=s?'<p>Sin inicios registrados con estos filtros.</p>':'<p>Medición del recorrido no disponible.</p>';
      return;
    }
    target.innerHTML+=`<div class="metrics-grid">
      <article><h3>Llegaron a WhatsApp (clic)</h3><output>${pct(s.clics,s.iniciados)}</output>${s.clics} de ${s.iniciados} inicios</article>
      <article><h3>Abandono estimado</h3><output>${pct(s.abandonados,s.iniciados)}</output>${s.abandonados} sin clic tras 24 h · ${s.pendientes} en plazo</article>
      <article><h3>Seguimiento en la Central</h3><output>${pct(s.vinculados,s.clics)}</output>${s.vinculados} vinculados de ${s.clics} clics</article>
      <article><h3>Entregas verificadas</h3><output>${s.entregados}</output>${pct(s.entregados,s.vinculados)} de los vinculados</article>
      </div>
      ${Object.entries(steps).map(([k,label])=>`<div class="meter-row"><span>${label}</span><strong>${s[k]} · ${pct(s[k],s.iniciados)}</strong>
        <div class="meter-track"><div class="meter-fill" style="width:${100*s[k]/s.iniciados}%"></div></div></div>`).join('')}
      <p class="jr-gap">${s.clics-s.registrados} clics sin registro web · ${s.registrados-s.vinculados} guardados sin vínculo único</p>`;
  }
  days.onchange=origin.onchange=draw;
  draw();
}

export function mountJourneyDemo(root) {
  const today='2026-12-23';
  const rows=Array.from({length:28},(_,i)=>Object.keys(channels).map((origen,j)=>{
    const clics=6-j+i%3;
    return {dia:shift(today,-i),origen,iniciados:12-j,revisados:9-j,clics,
      registrados:clics-Number(i%4===0),vinculados:clics-1,aceptados:clics-2,
      entregados:clics-2-Number(i===0),abandonados:i?6-i%3:0};
  })).flat();
  renderJourney(root,rows,today,true);
}
