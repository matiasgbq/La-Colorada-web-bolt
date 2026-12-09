import {parseReport,days,previous,value,rate,CAMPAIGNS,geoVisible,coordinates,LOCAL_BOUNDS,inBounds,boundsFor,project} from "./metrics-model.js";
const $=id=>document.getElementById(id);
const nf=new Intl.NumberFormat("es-AR",{maximumFractionDigits:2}),pf=new Intl.NumberFormat("es-AR",{style:"percent",maximumFractionDigits:1}),money=new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0});
const fmt=(v,kind="count")=>v==null?"—":kind==="pct"?pf.format(v):kind==="money"?money.format(v):nf.format(v);
let periods=[],revision=0;
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
const svg=(tag,attrs={})=>{const x=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));return x;};
const svgText=(root,x,y,text,attrs={})=>{const t=svg("text",{x,y,...attrs});t.textContent=text;root.append(t);};
function empty(target,text="Sin datos disponibles"){target.replaceChildren(el("p",text,"empty-metrics"));}
function cards(id,defs){const box=$(id);box.replaceChildren(...defs.map(([label,v,note,kind,prior])=>{const a=el("article");a.append(el("h3",label),el("output",fmt(v,kind)),el("small",note));if(v!=null&&prior!=null)a.append(el("div","Anterior: "+fmt(prior,kind),"metric-delta"));return a;}));}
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
function render(){
 const p=periods[Number($("period").value)],prev=p&&previous(periods,p),g=p?.ga4,s=p?.gsc,old=prev?.ga4,oldSeo=prev?.gsc;
 $("metrics-period").textContent=p?p.from+" a "+p.to+" · "+days(p)+" días · informe sincronizado":"";
 cards("kpis",[["Usuarios",value(g,"users"),"Personas según GA4",null,value(old,"users")],["Sesiones",value(g,"sessions"),"Visitas",null,value(old,"sessions")],["Páginas vistas",value(g,"pageViews"),"Vistas, no personas"],["Contacto WhatsApp",rate(value(g,"contactSessions"),value(g,"sessions")),"Sesiones con clic / sesiones","pct",rate(value(old,"contactSessions"),value(old,"sessions"))],["Clics WhatsApp",value(g,"whatsappClicks"),"Eventos, no ventas"],["Accesos /v1",value(g,"flyerVisits"),"Evento flyer_visit"],["Promos agregadas",value(g,"promoAdds"),"Evento promo_add"],["Interacción",rate(value(g,"engagedSessions"),value(g,"sessions")),"Sesiones con interacción","pct"]]);
 $("comparison").textContent=prev?"Período comparable: "+prev.from+" a "+prev.to+". Ver cifras anteriores en las tarjetas.":"Sin período anterior equivalente.";
 table("campaigns",Object.entries(CAMPAIGNS).map(([id,label])=>{const m=p?.campaigns?.find(x=>x.id===id)?.metrics;return [label,...["sessions","flyerVisits","promoAdds","whatsappClicks","orders","revenue"].map(k=>fmt(value(m,k),k==="revenue"?"money":"count"))];}),7);
 bars("funnel",[{label:"Sesiones totales",metrics:{n:value(g,"sessions")}},{label:"Sesiones con interacción",metrics:{n:value(g,"engagedSessions")}},{label:"Sesiones con clic a WhatsApp",metrics:{n:value(g,"contactSessions")}}],"n");
 cards("seo",[["Impresiones",value(s,"impressions"),"Apariciones en Google",null,value(oldSeo,"impressions")],["Clics",value(s,"clicks"),"Clics desde Google",null,value(oldSeo,"clicks")],["CTR",value(s,"ctr")??rate(value(s,"clicks"),value(s,"impressions")),"Clics / impresiones","pct"],["Posición media",value(s,"position"),"Menor número = mejor posición"]]);
 bars("queries",p?.queries,"clicks");bars("channels",p?.channels,"sessions");bars("devices",p?.devices,"sessions");bars("pages",p?.pages,"pageViews");bars("promos",p?.promos,"promoAdds");
 cards("business",[["Vistas del perfil",value(p?.business,"profileViews"),"Business Profile"],["Clics al sitio",value(p?.business,"websiteClicks"),"Business Profile"],["Llamadas",value(p?.business,"calls"),"Clics / acciones de llamada"],["Cómo llegar",value(p?.business,"routeRequests"),"Solicitudes de ruta"]]);
 cards("sales",[["Pedidos confirmados",value(p?.sales,"orders"),"Central · solo confirmados"],["Clientes nuevos",value(p?.sales,"newCustomers"),"Central · deduplicados"],["Ventas atribuibles",value(p?.sales,"revenue"),"Central · importe confirmado","money"],["Clics teléfono web",value(g,"phoneClicks"),"GA4"],["Clics cómo llegar web",value(g,"directionsClicks"),"GA4"],["Blog → menú",value(g,"blogClicks"),"GA4"]]);
 renderGeo(p);renderTrend(p);
}
function clear(){periods=[];$("period").replaceChildren(new Option("Sin datos",""));$("period").disabled=true;render();}
const sb="https://gwvaixuymtctmzrfoewl.supabase.co", key="sb_publishable_7N_w5yr54EyyPzs5nwfkqA_h8I5vbvl";
let accessToken=null,refreshToken=null,refreshing=false;
const statusText=t=>$("metrics-status").textContent=t;
function signedIn(on){$("metrics-login").hidden=on;$("refresh-metrics").disabled=!on;$("clear-report").disabled=!on;}
async function authRequest(grant,body,expectedRevision=revision){
 const res=await fetch(sb+"/auth/v1/token?grant_type="+grant,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 if(!res.ok)throw Error("Sesión inválida o vencida");
 const x=await res.json();if(!x.access_token||expectedRevision!==revision)throw Error("Sesión inválida");accessToken=x.access_token;refreshToken=x.refresh_token??null;
}
function logout(message="Sesión cerrada."){
 revision++;accessToken=null;refreshToken=null;clear();signedIn(false);$("metrics-password").value="";$("sync-info").textContent="";statusText(message);
}
async function loadRemote(){
 if(!accessToken||refreshing)return;refreshing=true;const mine=++revision;$("refresh-metrics").disabled=true;
 try{
  const request=()=>fetch(sb+"/functions/v1/la-colorada-web-metrics",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},body:JSON.stringify({action:"read"}),cache:"no-store"});
  let res=await request();
  if(res.status===401&&refreshToken){await authRequest("refresh_token",{refresh_token:refreshToken},mine);if(mine!==revision)return;res=await request();}
  if(mine!==revision)return;
  if(res.status===401||res.status===403){logout("Cuenta sin acceso a métricas o sesión vencida. Consultá al administrador.");return;}
  if(!res.ok)throw Error("No se pudo consultar Supabase");
  const data=await res.json();
  if(mine!==revision)return;
  if(!data.report){clear();statusText("Sin sincronizaciones disponibles todavía.");$("sync-info").textContent="Pendiente la primera ejecución exitosa.";return;}
  const old=periods[Number($("period").value)],parsed=parseReport(data.report);periods=parsed;
  $("period").replaceChildren(...periods.map((p,i)=>new Option(days(p)+" días · "+p.from+" a "+p.to,String(i))));
  const ix=old?periods.findIndex(p=>days(p)===days(old)&&p.from===old.from):-1;
  $("period").disabled=false;$("period").value=String(Math.max(0,ix));render();
  const stamp=new Date(data.synced_at);
  $("sync-info").textContent="Última sincronización exitosa: "+(Number.isFinite(stamp.valueOf())?stamp.toLocaleString("es-AR",{timeZone:"America/Argentina/Buenos_Aires"}):"sin fecha")+" · Datos con el retraso de cada fuente.";
  statusText(data.partial?"Sincronización parcial: indicadores ausentes no equivalen a cero.":"Datos sincronizados desde Supabase.");
 }catch{if(mine===revision)statusText("No se pudo actualizar. Se conserva la última lectura de esta sesión, si existe.");}
 finally{refreshing=false;if(accessToken)$("refresh-metrics").disabled=false;}
}
$("metrics-login").addEventListener("submit",async event=>{
 event.preventDefault();const button=event.currentTarget.querySelector("button");button.disabled=true;statusText("Iniciando sesión…");
 try{await authRequest("password",{email:$("metrics-email").value.trim(),password:$("metrics-password").value});$("metrics-password").value="";signedIn(true);await loadRemote();}
 catch{logout("No se pudo iniciar sesión. Usá una cuenta habilitada.");}finally{button.disabled=false;}
});
$("clear-report").addEventListener("click",()=>{const token=accessToken;logout();if(token)fetch(sb+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token}}).catch(()=>{});});
$("refresh-metrics").addEventListener("click",loadRemote);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&accessToken)loadRemote();});
setInterval(()=>{if(!document.hidden&&accessToken)loadRemote();},300000);
$("period").addEventListener("change",render);$("map-region").addEventListener("change",render);$("trend-metric").addEventListener("change",render);render();