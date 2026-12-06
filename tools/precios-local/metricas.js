"use strict";
const byId = id => document.getElementById(id);
const input = byId("snapshot"), select = byId("period");
const nf = new Intl.NumberFormat("es-AR", {maximumFractionDigits: 2});
const pf = new Intl.NumberFormat("es-AR", {style:"percent", maximumFractionDigits:2});
let periods = [];
function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
function days(row) { return (Date.parse(row.to)-Date.parse(row.from))/86400000+1; }
function validRow(row) {
  return row && validDate(row.from) && validDate(row.to) && [7,28].includes(days(row)) &&
    Number.isSafeInteger(row.clicks) && row.clicks >= 0 &&
    Number.isSafeInteger(row.impressions) && row.impressions >= row.clicks &&
    (row.position === null || (Number.isFinite(row.position) && row.position >= 1)) &&
    (row.impressions > 0 ? Number.isFinite(row.ctr) && row.ctr >= 0 && row.ctr <= 1 &&
      Math.abs(row.ctr - row.clicks/row.impressions) <= 0.001 : row.ctr === null || row.ctr === 0);
}
function reset() {
  periods=[];select.replaceChildren(new Option("Sin datos importados",""));select.disabled=true;
  for(const id of ["clicks","impressions","ctr","position"]) byId(id).textContent="—";
  byId("metrics-period").textContent="";
  byId("metrics-comparison").textContent="Comparación: sin datos.";
}
function render() {
  const row=periods[Number(select.value)];if(!row)return;
  byId("clicks").textContent=nf.format(row.clicks);
  byId("impressions").textContent=nf.format(row.impressions);
  byId("ctr").textContent=row.ctr===null?"—":pf.format(row.ctr);
  byId("position").textContent=row.position===null?"—":nf.format(row.position);
  byId("metrics-period").textContent=row.from+" a "+row.to+" · "+days(row)+" días. Lectura importada, no sincronización automática.";
  const prev=periods.find(p=>days(p)===days(row) && Date.parse(row.from)-Date.parse(p.to)===86400000);
  byId("metrics-comparison").textContent=prev ?
    "Período anterior ("+prev.from+" a "+prev.to+"): "+nf.format(prev.clicks)+" clics, "+nf.format(prev.impressions)+" impresiones. Diferencia: "+nf.format(row.clicks-prev.clicks)+" clics. Comparación provisional si hay días incompletos." :
    "No hay un período anterior equivalente importado.";
}
input.addEventListener("change",async()=>{
  reset();const file=input.files?.[0];if(!file){byId("metrics-status").textContent="Sin datos importados.";return;}
  try {
    if(file.size>100000)throw Error("Archivo demasiado grande");
    const data=JSON.parse(await file.text());
    if(data.schema!=="lc-web-metrics-v1" || data.source!=="Google Search Console" ||
      data.property!=="sc-domain:lacoloradacocina.com.ar" || !Array.isArray(data.periods) ||
      !data.periods.length || data.periods.length>100 || !data.periods.every(validRow) ||
      new Set(data.periods.map(p=>p.from+"/"+p.to)).size!==data.periods.length) throw Error("Formato o propiedad incorrectos");
    periods=data.periods.slice().sort((a,b)=>b.to.localeCompare(a.to)||days(a)-days(b));
    select.replaceChildren(...periods.map((p,i)=>new Option(days(p)+" días · "+p.from+" a "+p.to,String(i))));
    select.disabled=false;select.value="0";render();
    byId("metrics-status").textContent="Reporte importado localmente. Su procedencia debe verificarse con la fuente original.";
  }catch{reset();byId("metrics-status").textContent="No se pudo importar: se requiere un JSON válido de métricas de La Colorada.";}
});
select.addEventListener("change",render);
