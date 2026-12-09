import { parseReport } from "./metrics-model.js";
// Dedicated metrics endpoint: explicit auth for both modes, no public read/write.
const url = Deno.env.get("SUPABASE_URL") ?? "";
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ingestSecret = Deno.env.get("LC_METRICS_INGEST_SECRET") ?? "";
const allowed = (origin: string) => origin === "https://la-colorada-precios-local.vercel.app" || /^https:\/\/la-colorada-precios-local-[a-z0-9-]+-mati-agile-team\.vercel\.app$/.test(origin);
const maxBytes=2_000_000;
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const date=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
async function equal(a:string,b:string) {
 if(b.length<32||a.length>200)return false;
 const digest=async(x:string)=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(x)));
 const [l,r]=await Promise.all([digest(a),digest(b)]);return l.reduce((n,x,i)=>n|(x^r[i]),0)===0;
}
async function jsonBody(request:Request){
 const reader=request.body?.getReader();if(!reader)throw Error("body");
 let size=0;const chunks:Uint8Array[]=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw Error("size");}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
const serviceHeaders={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
async function db(path:string,options:RequestInit={}){
 const res=await fetch(url+"/rest/v1/"+path,{...options,headers:{...serviceHeaders,...options.headers},signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error("db");return res.status===204?null:await res.json();
}
function validReport(x:unknown):x is {schema:string,property:string,gaProperty:string,periods:Record<string,unknown>[]}{
 if(!isObject(x)||x.schema!=="lc-web-metrics-v2"||x.property!=="sc-domain:lacoloradacocina.com.ar"||x.gaProperty!=="558313622"||!Array.isArray(x.periods)||x.periods.length!==4)return false;
 const keys=new Set<string>();
 for(const p of x.periods){if(!isObject(p)||!date(p.from)||!date(p.to))return false;
 const n=(Date.parse(String(p.to))-Date.parse(String(p.from)))/86400000+1;
 if(![7,28].includes(n)||keys.has(p.from+"/"+p.to))return false;keys.add(p.from+"/"+p.to);
 if(Object.keys(p).some(k=>!["from","to","ga4","gsc","campaigns","channels","devices","pages","geo","daily"].includes(k)))return false;
 }
 try{parseReport(x);}catch{return false;}
 return x.periods.some(p=>isObject(p.ga4)&&typeof p.ga4.sessions==="number"||isObject(p.gsc)&&typeof p.gsc.clicks==="number");
}
Deno.serve(async request=>{
 const origin=request.headers.get("origin")??"";
 const headers:Record<string,string>={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
 if(allowed(origin))Object.assign(headers,{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"});
 const response=(status:number,body:unknown)=>new Response(status===204?null:JSON.stringify(body),{status,headers});
 if(request.method==="OPTIONS")return response(allowed(origin)?204:403,null);
 if(request.method!=="POST")return response(405,{error:"method"});
 if(!url||!service||!anon)return response(503,{error:"config"});
 try{
  const ingress=request.headers.get("X-LC-Metrics-Ingest");
  if(ingress!==null){
   if(!await equal(ingress,ingestSecret))return response(401,{error:"unauthorized"});
   const body=await jsonBody(request);
   if(body?.action!=="ingest"||typeof body.partial!=="boolean"||!validReport(body.report))return response(400,{error:"invalid"});
   const asOf=body.report.periods.map((p:Record<string,unknown>)=>String(p.to)).sort().at(-1)!;
   const existing=await db("lc_web_metrics_snapshots?select=partial&as_of=eq."+asOf+"&limit=1");
   if(body.partial&&existing?.[0]?.partial===false)return response(200,{ok:true,retained:true});
   await db("lc_web_metrics_snapshots?on_conflict=as_of",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({as_of:asOf,report:body.report,partial:body.partial,synced_at:new Date().toISOString()})});
   return response(200,{ok:true});
  }
  if(origin&&!allowed(origin))return response(403,{error:"origin"});
  const token=request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:"auth"});
  const auth=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token},signal:AbortSignal.timeout(10000)});
  if(!auth.ok)return response(401,{error:"auth"});
  const user=await auth.json();if(!/^[0-9a-f-]{36}$/i.test(user.id??""))return response(401,{error:"auth"});
  // Reuse only explicitly active and linked La Colorada memberships; no new grants.
  const members=await db("la_colorada_mcp_members?select=rol&user_id=eq."+user.id+"&activo=eq.true&limit=2");
  if(!members?.some((m:{rol:string})=>m.rol==="administrador"))return response(403,{error:"membership"});
  const body=await jsonBody(request);if(body?.action!=="read")return response(400,{error:"action"});
  const rows=await db("lc_web_metrics_snapshots?select=report,partial,synced_at&order=as_of.desc&limit=1");
  return response(200,rows?.[0]??{report:null});
 }catch{return response(503,{error:"unavailable"});}
});
