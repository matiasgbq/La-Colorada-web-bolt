import { renderJourney } from './recorrido.js';
import {days,previous,value,rate,CAMPAIGNS,geoVisible,coordinates,LOCAL_BOUNDS,inBounds,boundsFor,project} from "./metrics-model.js";
import {cartSummary, closedWeeks, loadGoogle, validDays, windows} from "./metrics-direct.js";
const $=id=>document.getElementById(id);
const nf=new Intl.NumberFormat("es-AR",{maximumFractionDigits:2}),pf=new Intl.NumberFormat("es-AR",{style:"percent",maximumFractionDigits:2}),money=new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0});
const fmt=(v,kind="count")=>v==null?"—":kind==="pct"?pf.format(v):kind==="money"?money.format(v):nf.format(v);
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
const svg=(tag,attrs={})=>{const x=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));return x;};
const svgText=(root,x,y,text,attrs={})=>{const t=svg("text",{x,y,...attrs});t.textContent=text;root.append(t);};
function empty(target,text="Sin datos disponibles"){target.replaceChildren(el("p",text,"empty-metrics"));}
function cards(id,defs){const box=$(id);box.replaceChildren(...defs.map(([label,v,note,kind,prior])=>{const a=el("article");a.append(el("h3",label),el("output",fmt(v,kind)),el("small",note));if(v!=null&&prior!=null){
    const delta=kind==="pct" ? (v-prior)*100 : v-prior;
    const suffix = id==="week-kpis" && delta!==0 ? " · "+(delta>0?"+":"")+fmt(delta)+(kind==="pct"?" p. p.":"") : "";
    a.append(el("div","Anterior "+fmt(prior,kind)+suffix,"metric-delta"));
  }return a;}));}
function table(id,rows,cols){const body=$(id).querySelector("tbody");body.replaceChildren();if(!rows.length){const tr=el("tr"),td=el("td","Sin datos disponibles");td.colSpan=cols;tr.append(td);body.append(tr);return;}for(const row of rows){const tr=el("tr");row.forEach((v,i)=>tr.append(el(i===0?"th":"td",v)));tr.firstChild.scope="row";body.append(tr);}}
function bars(id,rows,key){const node=$(id);if(!rows?.length){empty(node);return;}const ordered=rows.slice().sort((a,b)=>(value(b.metrics,key)??-1)-(value(a.metrics,key)??-1)).slice(0,15),max=Math.max(1,...ordered.map(r=>value(r.metrics,key)??0));node.replaceChildren();for(const r of ordered){const v=value(r.metrics,key),row=el("div",null,"meter-row");row.append(el("span",r.label),el("strong",fmt(v)));const track=el("div",null,"meter-track"),fill=el("div",null,"meter-fill");fill.style.width=(v==null?0:v/max*100)+"%";track.append(fill);row.append(track);node.append(row);}}
function renderGeo(p){
 const points=geoVisible(p),mapped=points.filter(coordinates),local=$("map-region").value==="local",bounds=local?LOCAL_BOUNDS:boundsFor(mapped),shown=mapped.filter(x=>inBounds(x,bounds)),w=720,h=370,chart=svg("svg",{viewBox:"0 0 720 370","aria-hidden":"true"});
 for(let i=0;i<=4;i++){const x=38+i*(w-76)/4,y=30+i*(h-60)/4;chart.append(svg("line",{x1:x,y1:30,x2:x,y2:h-30,class:"geo-grid"}),svg("line",{x1:38,y1:y,x2:w-38,y2:y,class:"geo-grid"}));svgText(chart,x,h-12,(bounds.west+i*(bounds.east-bounds.west)/4).toFixed(2)+"°",{fill:"#625653","font-size":10,"text-anchor":"middle"});svgText(chart,2,y,(bounds.north-i*(bounds.north-bounds.south)/4).toFixed(2)+"°",{fill:"#625653","font-size":9});}
 svgText(chart,w-45,20,"N ↑",{fill:"#625653","font-size":13});
 // Public reference, not a visit. Approximate location of La Horqueta.
 const landmark={lat:-34.49,lon:-58.55};if(inBounds(landmark,bounds)){const [x,y]=project(landmark,bounds);chart.append(svg("path",{d:"M "+x+" "+(y-7)+" l 7 7 -7 7 -7 -7 z",fill:"#4c504b"}));svgText(chart,x+10,y+16,"La Horqueta · referencia",{class:"geo-label"});}
 const max=Math.max(1,...shown.map(x=>x.sessions));for(const point of shown.slice().sort((a,b)=>b.sessions-a.sessions)){const [x,y]=project(point,bounds),radius=5+25*Math.sqrt(point.sessions/max);const circle=svg("circle",{cx:x,cy:y,r:radius,class:"geo-dot"});const title=svg("title");title.textContent=point.city+": "+fmt(point.sessions)+" sesiones";circle.append(title);chart.append(circle);svgText(chart,x,y-8,point.city,{class:"geo-label","text-anchor":"middle"});}
 $("geo-map").replaceChildren(chart);$("geo-note").textContent=shown.length?shown.length+" ciudades dibujadas · tamaño proporcional a sesiones (raíz cuadrada). "+(points.length-mapped.length)+" sin coordenadas.":p?.geo?"No hay ciudades con coordenadas suficientes para esta vista.":"Sin datos geográficos: la marca gris es solo una referencia territorial.";
 table("geo-table",points.map(x=>[x.city+(x.region?" · "+x.region:""),fmt(x.sessions),fmt(x.users)]),3);
}
function renderTrend(p){
 const k=$("trend-metric").value,rows=(p?.daily??[]).slice().sort((a,b)=>a.date.localeCompare(b.date)),known=rows.filter(x=>value(x.metrics,k)!=null);if(!known.length){empty($("trend"));$("trend-note").textContent="";return;}
 const w=720,h=200,chart=svg("svg",{viewBox:"0 0 720 200",role:"img","aria-label":"Evolución diaria"}),max=Math.max(1,...known.map(x=>x.metrics[k])),first=Date.parse(p.from),span=Math.max(1,days(p)-1),x=d=>40+(Date.parse(d)-first)/86400000/span*650,y=n=>170-n/max*140;
 for(let i=0;i<=4;i++){const n=max*i/4;chart.append(svg("line",{x1:40,y1:y(n),x2:690,y2:y(n),class:"geo-grid"}));svgText(chart,3,y(n)+4,fmt(n),{"font-size":10,fill:"#625653"});}
 let previousRow=null;for(const row of rows){const v=value(row.metrics,k);if(v==null){previousRow=null;continue;}if(previousRow&&Date.parse(row.date)-Date.parse(previousRow.date)===86400000)chart.append(svg("line",{x1:x(previousRow.date),y1:y(previousRow.metrics[k]),x2:x(row.date),y2:y(v),stroke:"#a42424","stroke-width":2}));const dot=svg("circle",{cx:x(row.date),cy:y(v),r:3.5,fill:"#a42424"}),title=svg("title");title.textContent=row.date+": "+fmt(v);dot.append(title);chart.append(dot);previousRow=row;}
 svgText(chart,40,190,p.from,{"font-size":11,fill:"#625653"});svgText(chart,690,190,p.to,{"font-size":11,fill:"#625653","text-anchor":"end"});$("trend").replaceChildren(chart);$("trend-note").textContent=known.length+" de "+days(p)+" días con dato. Los huecos no equivalen a cero.";
}
const showDate = date => new Date(date).toLocaleDateString("es-AR", {day:"numeric",month:"short",timeZone:"UTC"});
const rangeLabel = (from, to) => showDate(from) + (from.slice(0,4) !== to.slice(0,4) ? " "+from.slice(0,4) : "") +
  " – " + showDate(to) + " " + to.slice(0,4);
const channelLabels = new Map([
  ["Direct", "Directo"], ["Unassigned", "Sin asignar"], ["Organic Search", "Búsqueda orgánica"],
  ["Referral", "Referidos"], ["Organic Social", "Redes orgánicas"], ["Paid Social", "Redes pagas"],
  ["Paid Search", "Búsqueda paga"], ["Email", "Correo"],
]);


const zone = 'America/Argentina/Buenos_Aires';
const clock = new Intl.DateTimeFormat('es-AR', { timeZone:zone, hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
const api = SUPABASE_URL + '/functions/v1/la-colorada-pedidos-web?vista=metricas&recorrido=1';
const minute = 60000;

const template = `
  <div id="journey"></div>
  <div class="period-options" role="group" aria-label="Período del informe">
    <button data-period="week">Semana pasada</button>
    <button data-period="7">7 días</button>
    <button data-period="28">28 días</button>
  </div>
  <p id="metric-error" role="status" hidden></p>
  <div id="loaded" hidden>
    <div class="week-head">
      <div><h2 id="week-range"></h2><p id="week-compare"></p></div>
      <button class="today" id="today-history"><span>Carritos hoy →</span><b id="cart-today"></b><small>Día en curso</small></button>
    </div>
    <section class="cart-week">
      <div class="cart-title">
        <div><h3>Carritos guardados en la web</h3>
          <p class="muted">Al tocar «Enviar por WhatsApp». El registro muestra la intención de pedir. La confirmación ocurre en WhatsApp.</p></div>
        <button id="cart-detail">Ver carritos del período →</button>
      </div>
      <div class="weekly-pair">
        <div id="week-carts" class="metrics-grid"></div>
        <div id="cart-strip" aria-label="Carritos guardados por día"></div>
      </div>
      <p class="muted" id="week-cart-note"></p>
    </section>
    <div id="source-state" role="status"></div>
    <button id="authorize" hidden>Ver visitas con Google</button>
    <div id="week-web" hidden>
      <h2 class="subheading">Visitas y contacto</h2>
      <div id="week-kpis" class="metrics-grid"></div>
      <div class="weekly-pair">
        <section><h3>¿De dónde vienen?</h3><small>Sesiones por canal</small><div id="week-channels"></div></section>
        <section><h3>¿Qué hacen en la web?</h3><table id="week-events"><thead><tr><th>Acción</th><th>Período</th><th>Anterior</th></tr></thead><tbody></tbody></table></section>
      </div>
      <p class="muted">WhatsApp incluye todos los accesos de la página, también los que se hacen sin armar un carrito.</p>
    </div>
    <div id="deep" hidden>
      <section><h3>Evolución diaria</h3><div class="metrics-content"><div class="map-toolbar"><label for="trend-metric">Indicador</label><select id="trend-metric"><option value="sessions">Sesiones</option><option value="whatsappClicks">Clics WhatsApp</option><option value="flyerVisits">Accesos /v1</option><option value="clicks">Clics Google</option></select></div><div id="trend" class="chart-frame"></div><p id="trend-note" class="muted"></p></div></section>
      <details class="breakdown"><summary>Dispositivos y páginas más vistas</summary>
        <div class="metrics-content metric-columns"><div><h3>Sesiones por dispositivo</h3><div id="devices"></div></div>
        <div><h3>Páginas más vistas</h3><div id="pages"></div></div></div>
      </details>
      <details class="breakdown"><summary>Volantes y promociones</summary>
        <div class="scroll-table"><table id="campaigns"><thead><tr><th>Origen</th><th>Sesiones</th><th>Accesos /v1</th><th>Promos</th><th>Clics a WhatsApp</th></tr></thead><tbody></tbody></table></div>
        <p class="muted">Los accesos a /v1 pueden venir tanto del QR como de enlaces al volante.</p>
      </details>
      <details class="breakdown"><summary>¿Dónde están las visitas?</summary><div class="metrics-content"><div class="map-toolbar"><label for="map-region">Área</label><select id="map-region"><option value="local">Zona Norte y AMBA</option><option value="all">Todas las ciudades con coordenadas</option></select></div><div id="geo-map" class="map-frame" role="img" aria-label="Mapa geográfico de ciudades"></div><p id="geo-note" class="muted"></p><div class="scroll-table"><table id="geo-table"><thead><tr><th>Ciudad / región</th><th>Sesiones</th><th>Usuarios</th></tr></thead><tbody></tbody></table></div><p class="muted">Ubicación aproximada de visitas según GA4, no dirección del cliente ni cobertura de delivery. Se muestran solo ciudades con al menos 5 sesiones. Mapa esquemático geográfico sin calles.</p></div></details>
    </div>
    <section id="search-section" hidden><h3>Búsquedas en Google</h3><div id="seo" class="metrics-grid"></div></section>
    <p id="period-hint" class="muted" hidden>Elegí 7 o 28 días para ver la evolución, las búsquedas y las campañas.</p>
    <details class="metrics-help"><summary>Cómo leer los datos</summary>
      <p>La semana pasada abarca de lunes a domingo en Argentina. Los períodos de 7 y 28 días dejan tres días para el procesamiento de Google. Search Console usa su propio calendario.</p>
      <p>La tasa de contacto divide las sesiones con al menos un clic a WhatsApp por el total de sesiones. Un guion indica que falta el dato.</p>
      <p>Los carritos son registros de la Central. Una persona puede guardar varios. Sus importes reflejan lo elegido antes de confirmar. Se excluye la prueba técnica del 17/12/2026.</p>
    </details>
  </div>`;

function renderCarts(summary, before) {
  const prior = summary.complete && before.complete ? before : null;
  cards('week-carts', [
    ['Carritos guardados',summary.count,summary.phones==null?'Registros':fmt(summary.phones)+' con celular',null,prior?.count],
    ['Unidades',summary.units,'En los carritos',null,prior?.units],
    ['Valor de carritos',summary.amount,'Total elegido · ARS','money',prior?.amount],
    ['Promedio',summary.average,'Por carrito · ARS','money',prior?.average],
  ]);
  const notice = !summary.first ? 'La captura empezó el 17/12/2026. Sin datos para estas fechas.' :
    !summary.complete ? 'Cobertura parcial · '+rangeLabel(summary.first,summary.last)+'. El 17/12 fue parcial. Un guion indica que todavía no se medía.' :
    !prior ? 'Sin comparación hasta contar con dos períodos completos.' : 'La comparación usa períodos completos.';
  $('week-cart-note').textContent = notice;
  const max = Math.max(1,...summary.slots.map(s => s.row?.carritos ?? 0));
  const strip = $('cart-strip');
  strip.classList.toggle('many',summary.slots.length > 7);
  strip.replaceChildren(...summary.slots.map(({date,row,partial})=>{
    const column=el('div',null,!row?'no-day':partial?'half-day':'');
    const meter=el('div',null,'day-track'), bar=el('div',null,'day-bar');
    bar.style.height=((row?.carritos ?? 0)/max*100)+'%';
    meter.append(bar);
    const day=new Date(date).toLocaleDateString('es-AR',{weekday:'short',timeZone:'UTC'});
    column.title=showDate(date)+' · '+(!row?'sin medición':fmt(row.carritos)+' carritos'+(partial?' · parcial':''));
    column.append(el('b',fmt(row?.carritos)),meter,el('small',day),el('small',date.slice(8)+(partial&&row?'*':'')));
    return column;
  }));
}

function renderVisits(current, prior, weekly) {
  const g=current.ga4, old=prior.ga4, s=current.gsc, previousSeo=prior.gsc;
  $('week-web').hidden = g?.sessions == null;
  $('deep').hidden = weekly || (g?.sessions == null && !s);
  $('search-section').hidden = !s;
  $('period-hint').hidden = !weekly || g?.sessions == null;
  for (const detail of document.querySelectorAll('#deep details')) detail.hidden = g?.sessions == null;
  if (g?.sessions != null) {
    cards('week-kpis',[
      ['Usuarios',g.totalUsers,'Usuarios totales',null,old?.totalUsers],
      ['Sesiones',g.sessions,'Visitas a la web',null,old?.sessions],
      ['Sesiones con WhatsApp',g.contactSessions,'Al menos un clic',null,old?.contactSessions],
      ['Tasa de contacto',rate(g.contactSessions,g.sessions),'Con clic / sesiones','pct',rate(old?.contactSessions,old?.sessions)],
    ]);
    bars('week-channels',current.channels?.map(r=>({...r,label:channelLabels.get(r.label)??r.label})),'sessions');
    table('week-events',[
      ['Páginas vistas','pageViews'],['Sesiones con interacción','engagedSessions'],['Clics a WhatsApp','whatsappClicks'],
      ['Clics al teléfono','phoneClicks'],['Cómo llegar','directionsClicks'],['Desde el blog','blogClicks'],
      ['Promos agregadas','promoAdds'],
    ].map(([title,key])=>[title,fmt(g[key]),fmt(old?.[key])]),3);
    if (!weekly) {
      bars('devices',current.devices,'sessions');
      bars('pages',current.pages,'pageViews');
      table('campaigns',Object.entries(CAMPAIGNS).map(([id,label])=>{
        const m=current.campaigns?.find(x=>x.id===id)?.metrics;
        return [label,...['sessions','flyerVisits','promoAdds','whatsappClicks'].map(k=>fmt(value(m,k)))];
      }),5);
      renderGeo(current);
    }
  }
  if (s) cards('seo',[
    ['Impresiones',s.impressions,'Apariciones',null,previousSeo?.impressions],
    ['Clics',s.clicks,'Visitas desde Google',null,previousSeo?.clicks],
    ['CTR',s.ctr,'Clics / impresiones','pct',previousSeo?.ctr],
    ['Posición media',s.position,'Menor es mejor',null,previousSeo?.position],
  ]);
}

export function mountMetrics(root, {session, onUnauthorized, onStatus, openHistory, authorize}) {
  root.innerHTML = '<div class="metrics-page">'+template+'</div>';
  const controller = new AbortController();
  const {signal} = controller;
  const buttons = root.querySelectorAll('[data-period]');
  let choice = session.period ?? 'week';
  let running = false, checked = 0, cartDays, today, current, report, timer;

  function selectPeriod() {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.period === choice));
    if (!today) return;
    const weekly = choice === 'week';
    const list = weekly ? report?.weeks ?? closedWeeks(today) : report?.periods ?? windows(today);
    current = weekly ? list[0] : list.find(p => days(p) === Number(choice));
    const prior = previous(list, current);
    $('week-range').textContent = rangeLabel(current.from,current.to);
    $('week-compare').textContent = 'Comparación con '+rangeLabel(prior.from,prior.to)+
      (weekly ? ' · De lunes a domingo. Google puede seguir procesando los últimos días.' :
        ' · Corte de hace 3 días por la demora de Google.');
    $('cart-today').textContent = fmt(cartDays[0].carritos);
    renderCarts(cartSummary(cartDays,current),cartSummary(cartDays,prior));
    renderVisits(current,prior,weekly);
    if (!$('deep').hidden) {
      if (current.ga4?.sessions == null) $('trend-metric').value = 'clicks';
      renderTrend(current);
    }
    $('loaded').hidden = false;
  }
  for (const button of buttons) button.onclick = () => {
    session.period = choice = button.dataset.period;
    selectPeriod();
  };
  $('trend-metric').onchange = () => renderTrend(current);
  $('map-region').onchange = () => renderGeo(current);
  $('authorize').onclick = authorize;
  $('today-history').onclick = () => openHistory({from:today, to:today});
  $('cart-detail').onclick = () => openHistory({from:current.from,to:current.to});
  selectPeriod();

  function sources() {
    $('authorize').hidden = !!session.google && report?.ga !== 'sin permiso' && report?.search !== 'sin permiso';
    $('source-state').textContent = !session.google ? 'Carritos actualizados. Para ver también las visitas, ingresá con acceso de lectura a Google.' :
      report ? 'Analytics · '+report.ga+'   /   Search Console · '+report.search+
        '   /   '+clock.format(new Date(session.googleReport.checked))+' h' :
      'Consultando Analytics y Search Console…';
  }
  async function refresh() {
    if (running || signal.aborted) return;
    running = true;
    if (!today) onStatus('Consultando la Central…');
    try {
      const response = await fetch(api, {
        headers:{ Authorization:'Bearer '+session.token }, cache:'no-store', redirect:'error', credentials:'omit',
        signal:AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      });
      if (signal.aborted) return;
      if ([401,403].includes(response.status)) {
        destroy();
        root.replaceChildren();
        onStatus('');
        delete session.googleReport;
        onUnauthorized(response.status);
        return;
      }
      if (!response.ok) throw Error();
      const stats = await response.json();
      if (signal.aborted) return;
      if (!validDays(stats.days)) throw Error();
      const changed = JSON.stringify(stats.days) !== JSON.stringify(cartDays);
      cartDays = stats.days;
      today = cartDays[0].dia;
      renderJourney($('journey'),stats.journeys,today);
      checked = Date.now();
      $('metric-error').hidden = true;
      onStatus('Central · '+clock.format(new Date(checked))+' h · Argentina');
      const cache = session.googleReport;
      report = cache?.today === today ? cache.result : null;
      if (changed) {
        selectPeriod();
        sources();
      }
      if (!session.google || (report && checked-cache.checked < 20*minute)) return;
      try {
        const result = await loadGoogle(session.google,today,signal);
        if (signal.aborted) return;
        session.googleReport = {today,result,checked:Date.now()};
        report = result;
        selectPeriod();
        sources();
      } catch {
        if (signal.aborted) return;
        $('source-state').textContent = 'Google no se pudo actualizar. Los carritos siguen disponibles.';
      }
    } catch {
      if (signal.aborted) return;
      if (!today) onStatus('');
      $('metric-error').hidden = false;
      $('metric-error').textContent = 'La Central no se pudo actualizar. Se reintentará automáticamente.';
    } finally {
      running = false;
    }
  }
  const visibleRefresh = () => {
    if (!document.hidden && Date.now()-checked >= minute-500) refresh();
  };
  function destroy() {
    controller.abort();
    clearInterval(timer);
  }
  document.addEventListener('visibilitychange',visibleRefresh,{signal});
  timer = setInterval(() => { if (!document.hidden) refresh(); },minute);
  refresh();
  return {destroy,refresh};
}
