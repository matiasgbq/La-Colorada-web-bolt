import {parseReport,days,previous,value,rate,CAMPAIGNS,geoVisible,coordinates,LOCAL_BOUNDS,inBounds,boundsFor,project} from "./metrics-model.js";
import {metricsUrl, startGoogle, takeGoogleCode} from "./history-google.js";
import {cartSummary, closedWeeks, loadGoogle, validDays, windows} from "./metrics-direct.js";
const $=id=>document.getElementById(id);
const nf=new Intl.NumberFormat("es-AR",{maximumFractionDigits:2}),pf=new Intl.NumberFormat("es-AR",{style:"percent",maximumFractionDigits:2}),money=new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0});
const fmt=(v,kind="count")=>v==null?"—":kind==="pct"?pf.format(v):kind==="money"?money.format(v):nf.format(v);
let periods=[],revision=0;
const published = location.origin + location.pathname === metricsUrl;
let session = null, cartDays = [], weeklyReports = [], expire, controller;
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

function cartCards(target, current, prior) {
  const compare = current.complete && prior?.complete ? prior : null;
  const mobile = current.phones == null ? "Sin dato de celular" : fmt(current.phones)+" con celular";
  cards(target, [
    ["Carritos", current.count, mobile, null, compare?.count],
    ["Unidades", current.units, "Cantidades de la carta", null, compare?.units],
    ["Valor total", current.amount, "ARS en carritos", "money", compare?.amount],
    ["Valor promedio", current.average, "ARS por carrito", "money", compare?.average],
  ]);
}
function coverageLabel(summary) {
  if (!summary.first) return "Sin registros disponibles para estas fechas.";
  if (summary.complete) return "Período completo.";
  const start = summary.first === summary.last ? showDate(summary.first) : rangeLabel(summary.first, summary.last);
  return "Datos disponibles · " + start + "." + (summary.first === "2026-12-17" ? " El 17/12 fue parcial." : "");
}
function renderWeek() {
  const today = cartDays[0];
  $("weekly").hidden = !today;
  if (!today) {
    for (const id of ["week-range","week-compare","cart-today","week-kpis","week-channels",
      "week-carts","cart-strip","coverage","week-cart-note"]) $(id).replaceChildren();
    $("week-events").querySelector("tbody").replaceChildren();
    return;
  }
  const [current, prior] = weeklyReports.length ? weeklyReports : closedWeeks(today.dia);
  const g = current.ga4, old = prior.ga4;
  const recent = Date.parse(today.dia) - Date.parse(current.to) < 3 * 86400000;
  $("week-range").textContent = rangeLabel(current.from, current.to);
  $("week-compare").textContent = "Comparada con " + rangeLabel(prior.from, prior.to) +
    (g && recent ? " · GA4 todavía puede ajustar los últimos días." : "");
  $("cart-today").textContent = fmt(today.carritos);
  $("week-web").hidden = !g;
  if (g) {
    cards("week-kpis", [
      ["Usuarios totales",g.totalUsers,"GA4",null,old?.totalUsers],
      ["Sesiones",g.sessions,"Visitas a la web",null,old?.sessions],
      ["Sesiones con WhatsApp",g.contactSessions,"Al menos un clic",null,old?.contactSessions],
      ["Tasa de contacto",rate(g.contactSessions,g.sessions),"Sesiones con clic / sesiones","pct",rate(old?.contactSessions,old?.sessions)],
    ]);
    const channels = current.channels?.slice(0,3).map(row => ({
      ...row, label:channelLabels.get(row.label) ?? row.label,
    }));
    bars("week-channels",channels,"sessions");
    table("week-events",[
      ["Páginas vistas","pageViews"],["Clics a WhatsApp","whatsappClicks"],
      ["Clics al teléfono","phoneClicks"],["Cómo llegar","directionsClicks"],
    ].map(([label,key]) => [label,fmt(g[key]),fmt(old?.[key])]),3);
  }

  const summary = cartSummary(cartDays,current), previousWeek = cartSummary(cartDays,prior);
  $("coverage").textContent = summary.complete ? "Semana completa" : summary.first ? "Semana parcial" : "Sin cobertura";
  $("week-cart-note").textContent = (summary.complete ? "" : coverageLabel(summary)+" ") +
    (summary.complete && previousWeek.complete ? "Comparación con la semana anterior." : "Comparación pendiente hasta tener dos semanas completas.");
  cartCards("week-carts",summary,previousWeek);
  const max = Math.max(1, ...summary.slots.map(s => s.row?.carritos ?? 0));
  $("cart-strip").replaceChildren(...summary.slots.map(({date,row,partial}) => {
    const column = el("div",null, !row?"no-day":partial?"half-day":"");
    const meter = el("div",null,"day-track"), bar = el("div",null,"day-bar");
    bar.style.height = ((row?.carritos ?? 0)/max * 100)+"%";
    meter.append(bar);
    const day = new Date(date).toLocaleDateString("es-AR",{weekday:"short",timeZone:"UTC"});
    const note = !row ? "sin medición" : fmt(row.carritos)+" carritos"+(partial?" · parcial":"");
    column.title = showDate(date)+" · "+note;
    column.append(el("b",fmt(row?.carritos)),meter,el("small",day),el("small",date.slice(8)+(partial && row ? "*":"")));
    return column;
  }));
}
function render(){
 const p=periods[Number($("period").value)],prev=p&&previous(periods,p),g=p?.ga4,s=p?.gsc,old=prev?.ga4,oldSeo=prev?.gsc;
 $("period-detail").hidden = !p;
 $("google-detail").hidden = !p || (!!session && !g && !s);
 $("extra-sources").hidden = !p?.business && !p?.sales;
 $("metrics-period").textContent = p ? (session ? "Cierre con 3 días de margen" : "Informe importado") +
   (prev ? " · Anterior " + rangeLabel(prev.from,prev.to) : "") : "";
 renderWeek();
 $("cart-info").hidden = !cartDays.length || !p;
 if (cartDays.length && p) {
   const observed = cartSummary(cartDays,p), before = prev && cartSummary(cartDays,prev);
   cartCards("cart-cards",observed,before);
   $("cart-note").textContent = coverageLabel(observed) + (observed.complete && before?.complete ?
     " Cifras anteriores sobre la misma cantidad de días." : " Sin comparación entre períodos incompletos.") +
     " Los valores corresponden a los carritos antes de la confirmación.";
 } else $("cart-cards").replaceChildren();
 cards("kpis",[["Usuarios activos",value(g,"users"),"Actividad según GA4",null,value(old,"users")],["Sesiones",value(g,"sessions"),"Visitas",null,value(old,"sessions")],["Páginas vistas",value(g,"pageViews"),"Vistas de páginas",null,value(old,"pageViews")],["Contacto WhatsApp",rate(value(g,"contactSessions"),value(g,"sessions")),"Sesiones con clic / sesiones","pct",rate(value(old,"contactSessions"),value(old,"sessions"))],["Sesiones con WhatsApp",value(g,"contactSessions"),"Al menos un clic",null,value(old,"contactSessions")],["Clics WhatsApp",value(g,"whatsappClicks"),"Eventos, no ventas"],["Teléfono",value(g,"phoneClicks"),"Clics para llamar"],["Cómo llegar",value(g,"directionsClicks"),"Clics en indicaciones"],["Desde el blog",value(g,"blogClicks"),"Clics al menú o contacto"],["Accesos /v1",value(g,"flyerVisits"),"Evento flyer_visit"],["Promos agregadas",value(g,"promoAdds"),"Evento promo_add"],["Interacción",rate(value(g,"engagedSessions"),value(g,"sessions")),"Sesiones con interacción","pct"]]);
 $("comparison").textContent=prev?"Período comparable: "+prev.from+" a "+prev.to+". Ver cifras anteriores en las tarjetas.":"Sin período anterior equivalente.";
 table("campaigns",Object.entries(CAMPAIGNS).map(([id,label])=>{const m=p?.campaigns?.find(x=>x.id===id)?.metrics;return [label,...["sessions","flyerVisits","promoAdds","whatsappClicks","orders","revenue"].map(k=>fmt(value(m,k),k==="revenue"?"money":"count"))];}),7);
 bars("funnel",[{label:"Sesiones totales",metrics:{n:value(g,"sessions")}},{label:"Sesiones con interacción",metrics:{n:value(g,"engagedSessions")}},{label:"Sesiones con clic a WhatsApp",metrics:{n:value(g,"contactSessions")}}],"n");
 cards("seo",[["Impresiones",value(s,"impressions"),"Apariciones en Google",null,value(oldSeo,"impressions")],["Clics",value(s,"clicks"),"Clics desde Google",null,value(oldSeo,"clicks")],["CTR",value(s,"ctr")??rate(value(s,"clicks"),value(s,"impressions")),"Clics / impresiones","pct"],["Posición media",value(s,"position"),"Menor número = mejor posición"]]);
 bars("queries",p?.queries,"clicks");bars("channels",p?.channels,"sessions");bars("devices",p?.devices,"sessions");bars("pages",p?.pages,"pageViews");bars("promos",p?.promos,"promoAdds");
 cards("business",[["Vistas del perfil",value(p?.business,"profileViews"),"Business Profile"],["Clics al sitio",value(p?.business,"websiteClicks"),"Business Profile"],["Llamadas",value(p?.business,"calls"),"Clics / acciones de llamada"],["Cómo llegar",value(p?.business,"routeRequests"),"Solicitudes de ruta"]]);
 cards("sales",[["Pedidos confirmados",value(p?.sales,"orders"),"Central · solo confirmados"],["Clientes nuevos",value(p?.sales,"newCustomers"),"Central · deduplicados"],["Ventas atribuibles",value(p?.sales,"revenue"),"Central · importe confirmado","money"],["Clics teléfono web",value(g,"phoneClicks"),"GA4"],["Clics cómo llegar web",value(g,"directionsClicks"),"GA4"],["Blog → menú",value(g,"blogClicks"),"GA4"]]);
 renderGeo(p);renderTrend(p);
}
function clear(){periods=[];$("period").replaceChildren(new Option("Sin informe",""));$("period").disabled=true;$("clear-report").disabled=true;render();}
$("snapshot").addEventListener("change",async()=>{if(session||$("snapshot").disabled)return;const mine=++revision;clear();const file=$("snapshot").files?.[0];if(!file)return;try{if(file.size>2000000)throw Error("Archivo demasiado grande");const data=parseReport(JSON.parse(await file.text()));if(mine!==revision)return;showPeriods(data);$("clear-report").disabled=false;$("metrics-status").textContent="Informe cargado en esta pestaña. Verificar procedencia con la fuente original.";render();}catch{if(mine===revision){clear();$("metrics-status").textContent="No se pudo importar: formato, propiedad o métricas inválidos.";}}});
$("clear-report").addEventListener("click",()=>{revision++;$("snapshot").value="";clear();$("metrics-status").textContent="Informe eliminado de la pantalla."});
$("period").addEventListener("change",render);$("map-region").addEventListener("change",render);$("trend-metric").addEventListener("change",render);render();

function busy(on) {
  $("open-google").disabled = $("only-carts").disabled = $("snapshot").disabled = on;
}
function endSession(message) {
  revision++;
  controller?.abort();
  clearTimeout(expire);
  session = null;
  cartDays = [];
  weeklyReports = [];
  $("snapshot").value = "";
  $("manual").hidden = false;
  $("exit").hidden = true;
  $("connect").hidden = !published;
  busy(false);
  clear();
  $("metrics-status").textContent = message;
}
function showPeriods(reports) {
  periods = reports;
  $("period").replaceChildren(...reports.map((p,i) => new Option(days(p)+" días · "+rangeLabel(p.from,p.to),String(i))));
  $("period").disabled = false;
  render();
}
const choose = "Entrá con tu cuenta del equipo para actualizar los datos.";
async function connect(view) {
  if (!published || session || $("open-google").disabled) return;
  busy(true);
  revision++;
  clear();
  $("snapshot").value = "";
  $("metrics-status").textContent = "Abriendo Google…";
  try { location.assign(await startGoogle(SUPABASE_URL, sessionStorage, view)); }
  catch { endSession("No se pudo abrir Google. Probá desde Chrome o Safari."); }
}

async function update({credentials, googleReports}) {
  const mine = ++revision;
  busy(true);
  $("metrics-status").textContent = "Comprobando acceso a la Central…";
  controller = new AbortController();
  const signal = controller.signal;
  const opts = {cache:"no-store", credentials:"omit", redirect:"error"};
  try {
    const auth = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=pkce", {
      ...opts, method:"POST", signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),
      headers:{apikey:SUPABASE_KEY,"Content-Type":"application/json"}, body:JSON.stringify(credentials),
    });
    if (!auth.ok) throw Error();
    const data = await auth.json();
    if (mine !== revision) return;
    if (!data.access_token || !Number.isFinite(data.expires_in) || data.expires_in<=0) throw Error();
    session = data.access_token;
    expire = setTimeout(() => endSession("Tu sesión venció. "+choose), data.expires_in * 1000);
    const response = await fetch(SUPABASE_URL + "/functions/v1/la-colorada-pedidos-web?vista=metricas", {
      ...opts, signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
      headers:{Authorization:"Bearer "+session},
    });
    if (mine !== revision) return;
    if (response.status===403) return endSession("Esta cuenta no tiene acceso a las métricas de la Central.");
    if (!response.ok) throw Error();
    const stats = await response.json();
    if (mine !== revision) return;
    if (!validDays(stats.days)) throw Error();
    cartDays = stats.days;
    const today = cartDays[0].dia;
    $("manual").hidden = $("connect").hidden = true;
    $("exit").hidden = false;
    showPeriods(windows(today));
    const stamp = new Intl.DateTimeFormat("es-AR",{
      timeZone:"America/Argentina/Buenos_Aires",dateStyle:"short",timeStyle:"short",
    }).format(new Date());
    const base = "Central · "+stamp+" (Argentina). ";
    if (!googleReports) {
      $("metrics-status").textContent = base+"Solo carritos. Analytics y Search Console sin consultar.";
      return;
    }
    $("metrics-status").textContent = base+"Actualizando Analytics y Search Console…";
    try {
      const result = await loadGoogle(data.provider_token, today, signal);
      if (mine !== revision) return;
      const chosen = periods[$("period").selectedIndex];
      weeklyReports = result.weeks;
      showPeriods(result.periods);
      $("period").selectedIndex = Math.max(0, periods.findIndex(p => p.from === chosen?.from && p.to === chosen?.to));
      render();
      $("metrics-status").textContent = base+"Analytics · "+result.ga+". Search Console · "+result.search+".";
    } catch {
      if (mine===revision) $("metrics-status").textContent = base+"No pudimos validar el informe de Google.";
    }
  } catch {
    if (mine===revision) endSession("No pudimos verificar tu acceso o actualizar la Central. Volvé a ingresar.");
  }
}
$("exit").addEventListener("click",()=>{
  const active = session;
  endSession(choose);
  if (active) fetch(SUPABASE_URL+"/auth/v1/logout?scope=local",{
    method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+active},redirect:"error",
  }).catch(()=>{});
});
$("open-google").addEventListener("click",()=>connect("metrics"));
$("only-carts").addEventListener("click",()=>connect("carts"));
if (published) {
  $("connect").hidden = false;
  $("metrics-status").textContent = choose;
  const url = new URL(location.href);
  if (url.search || url.hash) history.replaceState(null, "", url.pathname);
  if (url.searchParams.has("code") || url.searchParams.has("error") || url.searchParams.has("error_code") || url.hash) {
    try {
      const pending = takeGoogleCode(url, sessionStorage);
      if (pending) update(pending);
      else endSession("No se completó el ingreso. "+choose);
    } catch { endSession("Volvé a entrar en esta misma pestaña."); }
  }
} else {
  $("metrics-status").textContent = "Vista previa sin consultas a datos reales. Podés importar un informe de prueba.";
}
window.addEventListener("pagehide",()=>endSession(published?choose:"Vista previa sin conexión."));
