// Pure report model; never fetches, writes or stores data.
export const PROPERTY = "sc-domain:lacoloradacocina.com.ar";
export const GA_PROPERTY = "558313622";
export const CAMPAIGNS = {volante_v1:"Volante 1 · /v1",oficinas:"Oficinas · /o",direct:"Directo",other:"Otros canales",unknown:"Sin atribución"};
export const COUNT_KEYS = ["users","totalUsers","sessions","engagedSessions","pageViews","contactSessions","whatsappClicks","phoneClicks","directionsClicks","blogClicks","flyerVisits","promoAdds","clicks","impressions","orders","newCustomers","profileViews","websiteClicks","calls","routeRequests"];
export const RATE_KEYS = ["ctr","position","revenue"];
const own = (x,k) => Object.prototype.hasOwnProperty.call(x,k);
const object = x => x && typeof x === "object" && !Array.isArray(x);
const number = (x,k) => x == null || (Number.isFinite(x) && x >= 0 && (!COUNT_KEYS.includes(k) || Number.isSafeInteger(x)));
const day = x => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
export const days = p => (Date.parse(p.to)-Date.parse(p.from))/86400000+1;
export const value = (obj,k) => obj?.[k] ?? null;
export const rate = (a,b) => a != null && b != null && b>0 ? a/b : null;
export function previous(periods,p){return periods.find(x=>days(x)===days(p)&&Date.parse(p.from)-Date.parse(x.to)===86400000);}
const boundedText = x => typeof x==="string" && x.length>0 && x.length<=160 && !/[\r\n<>]/.test(x);
function metrics(x){return object(x)&&Object.entries(x).every(([k,v])=>[...COUNT_KEYS,...RATE_KEYS].includes(k)&&number(v,k))&&(x.ctr==null||x.ctr<=1)&&(x.position==null||x.position>=1)&&(x.contactSessions==null||x.sessions==null||x.contactSessions<=x.sessions)&&(x.engagedSessions==null||x.sessions==null||x.engagedSessions<=x.sessions)&&(x.clicks==null||x.impressions==null||x.clicks<=x.impressions);}
function rows(x,valid){return x==null || (Array.isArray(x)&&x.length<=500&&x.every(valid));}
function period(p){
 if(!object(p)||!day(p.from)||!day(p.to)||![7,28].includes(days(p)))return false;
 for(const k of ["ga4","gsc","business","sales"])if(p[k]!=null&&!metrics(p[k]))return false;
 if(!rows(p.campaigns,x=>object(x)&&own(CAMPAIGNS,x.id)&&metrics(x.metrics)))return false;
 if(p.campaigns&&new Set(p.campaigns.map(x=>x.id)).size!==p.campaigns.length)return false;
 if(!rows(p.daily,x=>object(x)&&day(x.date)&&x.date>=p.from&&x.date<=p.to&&metrics(x.metrics)))return false;
 if(p.daily&&new Set(p.daily.map(x=>x.date)).size!==p.daily.length)return false;
 if(!rows(p.geo,x=>object(x)&&boundedText(x.city)&&(x.region==null||boundedText(x.region))&&Number.isSafeInteger(x.sessions)&&x.sessions>=0&&number(x.users,"users")&&((x.lat==null&&x.lon==null)||(Number.isFinite(x.lat)&&Math.abs(x.lat)<=90&&Number.isFinite(x.lon)&&Math.abs(x.lon)<=180))))return false;
 for(const k of ["channels","devices","pages","queries","promos"])if(!rows(p[k],x=>object(x)&&boundedText(x.label)&&metrics(x.metrics)))return false;
 return true;
}
export function parseReport(raw){
 if(!object(raw))throw Error("Formato inválido");
 let periods;
 if(raw.schema==="lc-web-metrics-v1"&&raw.source==="Google Search Console"&&raw.property===PROPERTY&&Array.isArray(raw.periods)){
  periods=raw.periods.map(({from,to,clicks,impressions,ctr,position})=>({from,to,gsc:{clicks,impressions,ctr,position}}));
 }else if(raw.schema==="lc-web-metrics-v2"&&raw.property===PROPERTY&&raw.gaProperty===GA_PROPERTY&&Array.isArray(raw.periods)){
  periods=raw.periods;
 }else throw Error("Propiedad o esquema incorrecto");
 if(periods.length<1||periods.length>100||!periods.every(period)||new Set(periods.map(p=>p.from+"/"+p.to)).size!==periods.length)throw Error("Períodos o métricas inválidos");
 return periods.slice().sort((a,b)=>b.to.localeCompare(a.to)||days(a)-days(b));
}
export const geoVisible = p => (p?.geo??[]).filter(x=>x.sessions>=5).sort((a,b)=>b.sessions-a.sessions);
export const coordinates = x => Number.isFinite(x.lat)&&Number.isFinite(x.lon);
export const LOCAL_BOUNDS = {west:-58.82,east:-58.20,south:-34.83,north:-34.24};
export const inBounds = (x,b) => coordinates(x)&&x.lon>=b.west&&x.lon<=b.east&&x.lat>=b.south&&x.lat<=b.north;
export function boundsFor(points){
 if(!points.length)return LOCAL_BOUNDS;
 const lons=points.map(p=>p.lon),lats=points.map(p=>p.lat),w=Math.min(...lons),e=Math.max(...lons),s=Math.min(...lats),n=Math.max(...lats);
 const dx=Math.max((e-w)*.15,.08),dy=Math.max((n-s)*.15,.08);
 return {west:w-dx,east:e+dx,south:s-dy,north:n+dy};
}
export function project(x,b,w=720,h=370){return [38+(x.lon-b.west)/(b.east-b.west)*(w-76),h-30-(x.lat-b.south)/(b.north-b.south)*(h-60)];}
