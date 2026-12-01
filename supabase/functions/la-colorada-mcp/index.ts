import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createMcpHandler, McpServer } from "npm:@modelcontextprotocol/server@2.0.0";
import { pipeline } from "npm:@supabase/middleware@1";
import { withOAuthProtectedResource, withSupabase } from "npm:@supabase/server@1.6.0";
import { createClient } from "npm:@supabase/supabase-js@2.93.1";
import { z } from "npm:zod@4.3.6";

const catalogUrl = "https://la-colorada-precios-local.vercel.app/api/catalog";
const orderSelect = "id,cliente,direccion,horario_entrega,estado,total,forma_pago,notas,created_at,updated_at,items:la_colorada_pedido_items(id,cantidad,descripcion,precio_unitario,notas)";
const text = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }] });
const fail = (message: string) => ({ ...text({ ok: false, error: message }), isError: true });
const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const requestId = z.string().uuid().describe("UUID de la operación; conservar en reintentos para no duplicar.");
const line = z.object({
  codigo: z.string().min(1).max(80), cantidad: z.number().int().min(1).max(200),
  segundo_gusto: z.string().min(1).max(80).optional(),
  adicional: z.string().min(1).max(80).optional(),
});
const lines = z.array(line).min(1).max(50);
const normalize = (v: string) => v.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
function safeError(e: unknown) {
  const s = e instanceof Error ? e.message : String(e);
  return /^[a-z0-9_]{1,100}$/.test(s) ? s : "operacion_no_confirmada";
}
async function digest(value: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(pipeline(
  [withOAuthProtectedResource(), withSupabase({ auth: "user" })],
  async (req, { supabase }) => {
    // This is not the project's general-purpose MCP. Authentication AND an explicit
    // verified user/registered OAuth-client allowlist are mandatory, even for reads.
    try {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i,"");
      if (!token) return json({error:"unauthorized"},401);
      const { data: userData, error: userError } = await supabase.auth.getUser(token);
      const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
      const user = userData?.user;
      const clientId = (claimsData?.claims as Record<string,unknown> | undefined)?.client_id;
      if (userError || claimsError || !user?.email || !user.email_confirmed_at || typeof clientId !== "string")
        return json({error:"oauth_identity_required"},403);
      const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
      const key = keys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!key) return json({error:"server_not_configured"},503);
      const db = createClient(Deno.env.get("SUPABASE_URL")!,key,{auth:{persistSession:false,autoRefreshToken:false}});
      const [member, client] = await Promise.all([
        db.from("la_colorada_mcp_members").select("rol").eq("user_id",user.id).eq("email",user.email.toLowerCase()).eq("activo",true).maybeSingle(),
        db.from("la_colorada_mcp_clients").select("client_id").eq("client_id",clientId).eq("activo",true).maybeSingle()
      ]);
      if (member.error || client.error) return json({error:"authorization_unavailable"},503);
      if (!member.data || !client.data) return json({error:"operator_not_authorized"},403);
      const role = member.data.rol;
      async function rules() {
        const {data,error} = await db.from("la_colorada_reglas_operativas").select("codigo,instruccion,version,actualizado_en").eq("activa",true).order("codigo");
        if(error || !data?.length) throw new Error("reglas_no_disponibles");
        return data;
      }
      async function catalog() {
        const r=await fetch(catalogUrl,{headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(8000)});
        if(!r.ok) throw new Error("catalogo_no_disponible");
        const data=await r.json();
        if(!Array.isArray(data) || !data.length) throw new Error("catalogo_no_disponible");
        return data as {name:string,items:{code:string,name:string,price:number,addons?:{code:string,name:string,price:number}[]}[]}[];
      }
      async function quote(items:z.infer<typeof lines>, currentRules: Awaited<ReturnType<typeof rules>>) {
        const c=await catalog();
        const available=c.flatMap(cat=>cat.items.map(item=>({...item,category:cat.name})));
        const resolve=(code:string)=>{
          const matches=available.filter(i=>i.code===code);
          if(matches.length!==1 || !Number.isSafeInteger(matches[0].price) || matches[0].price<0) throw new Error("codigo_o_precio_no_verificado");
          return matches[0];
        };
        const priced=items.map(l=>{
          const a=resolve(l.codigo);
          let name=a.name,price=a.price;
          if(l.segundo_gusto){
            if(l.adicional) throw new Error("combinacion_no_soportada");
            const b=resolve(l.segundo_gusto);
            const pizza=(x:typeof a)=>normalize(x.category).includes("pizza")&&/^PIZ\d{3}$/.test(x.code)&&x.code!=="PIZ016"&&!/chica|individual/.test(normalize(x.name));
            if(!pizza(a)||!pizza(b)) throw new Error("gustos_de_pizza_incompatibles");
            name="½ "+a.name+" + ½ "+b.name; price=Math.round((a.price+b.price)/2);
          }
          if(l.adicional){
            const addon=a.addons?.find(x=>x.code===l.adicional);
            if(!addon || !Number.isSafeInteger(addon.price) || addon.price<0) throw new Error("adicional_no_verificado");
            name+=" + "+addon.name; price+=addon.price;
          }
          return {cantidad:l.cantidad,descripcion:name,precio_unitario:price,notas:null};
        });
        const total=priced.reduce((s,l)=>s+l.cantidad*l.precio_unitario,0);
        if(!Number.isSafeInteger(total)||total>2147483647) throw new Error("total_fuera_de_rango");
        return {moneda:"ARS",items:priced,total,cotizacion_id:await digest({items,priced,total,rules:currentRules}),reglas:currentRules};
      }
      async function getOrder(orderId:number) {
        const {data,error}=await db.from("la_colorada_pedidos").select(orderSelect).eq("id",orderId).single();
        if(error||!data) throw new Error("pedido_no_verificado");
        return data;
      }
      async function operation(request_id:string,accion:string,payload:unknown){
        const {data,error}=await db.rpc("la_colorada_mcp_operacion",{p_actor:user!.id,p_request:request_id,p_accion:accion,p_payload:payload});
        if(error||!data?.ok||!data.id) throw new Error(error?.message||"operacion_no_confirmada");
        const pedido=await getOrder(data.id);
        return {ok:true,repetido:data.repetido,pedido};
      }
      const handler=createMcpHandler(()=>{
        const server=new McpServer({name:"la-colorada-central-pedidos",version:"0.1.0"});
        const wrap=(fn:(args:any,reglas:Awaited<ReturnType<typeof rules>>)=>Promise<unknown>)=>async(args:any)=>{
          try {const current=await rules();return text(await fn(args,current));}catch(e){return fail(safeError(e));}
        };
        const read={readOnlyHint:true,destructiveHint:false,openWorldHint:false};
        const write={readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false};
        server.registerTool("consultar_reglas",{description:"Consultar todas las reglas operativas vigentes de La Colorada. Leer al comenzar cada tarea y no usar reglas recordadas como fuente oficial.",inputSchema:z.object({}),annotations:read},wrap(async(_,r)=>({reglas:r,rol:role})));
        server.registerTool("consultar_catalogo",{description:"Leer los códigos y precios oficiales actuales. No inventar códigos o precios.",inputSchema:z.object({busqueda:z.string().max(150).optional()}),annotations:read},wrap(async(a)=>{
          const c=await catalog(); const q=normalize(a.busqueda||"");
          return {moneda:"ARS",categorias:c.map(cat=>({...cat,items:cat.items.filter(i=>normalize(cat.name+" "+i.name+" "+i.code).includes(q))})).filter(cat=>cat.items.length)};
        }));
        server.registerTool("validar_direccion",{description:"Preparar la comprobación manual de domicilio. No geocodifica ni valida distancia: se requiere corroborar localidad, partido y proximidad a La Colorada antes de registrar.",inputSchema:z.object({direccion:z.string().min(3).max(300),localidad:z.string().min(2).max(100).optional(),partido:z.string().max(100).optional()}),annotations:{...read,openWorldHint:true}},wrap(async(a,r)=>{
          const query=[a.direccion,a.localidad,a.partido,"Buenos Aires, Argentina"].filter(Boolean).join(", ");
          return {direccion_propuesta:query,verificada:false,requiere_confirmacion:true,mapa:"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(query),reglas:r.filter(x=>x.codigo.startsWith("GEO-"))};
        }));
        server.registerTool("cotizar_pedido",{description:"Calcular precio con catálogo vivo, cantidades y dos gustos si corresponde. Entrega una cotización exacta que se vuelve a verificar al crear.",inputSchema:z.object({items:lines}),annotations:read},wrap(async(a,r)=>quote(a.items,r)));
        server.registerTool("consultar_pedidos",{description:"Consultar pedidos de La Colorada por ID, activos o últimos pedidos. No accede a Masala ni a otras empresas.",inputSchema:z.object({id:id.optional(),modo:z.enum(["activos","historial"]).default("activos"),limite:z.number().int().min(1).max(100).default(30)}),annotations:read},wrap(async(a)=>{
          if(a.id) return {pedido:await getOrder(a.id)};
          let q=db.from("la_colorada_pedidos").select(orderSelect).order("created_at",{ascending:a.modo==="activos"}).limit(a.limite);
          if(a.modo==="activos") q=q.not("estado","in","(entregado,cancelado)");
          const {data,error}=await q;if(error)throw new Error("consulta_no_disponible");return {pedidos:data};
        }));
        server.registerTool("crear_pedido",{description:"Crear un pedido real con cotización vigente. Requiere comprobación humana de dirección de delivery. Devuelve el pedido leído después de guardar; conservar UUID ante reintentos.",inputSchema:z.object({request_id:requestId,cliente:z.string().min(1).max(150),entrega:z.enum(["delivery","retiro"]),direccion:z.string().max(300).optional(),direccion_confirmada:z.boolean(),horario_entrega:z.string().max(40).optional(),notas:z.string().max(500).optional(),items:lines,cotizacion_id:z.string().length(64)}),annotations:write},wrap(async(a,r)=>{
          // Check idempotency before recotizing so retries survive later catalog changes.
          const prior=await db.from("la_colorada_mcp_audit").select("pedido_id,accion,payload").eq("actor_id",user.id).eq("request_id",a.request_id).maybeSingle();
          if(prior.error)throw new Error("verificacion_duplicado_no_disponible");
          const original={cliente:a.cliente,entrega:a.entrega,direccion:a.direccion||null,horario_entrega:a.horario_entrega||null,notas:a.notas||null,items:a.items,cotizacion_id:a.cotizacion_id};
          if(prior.data){
            if(prior.data.accion!=="crear_pedido"||await digest(prior.data.payload?.origen)!==await digest(original)) {
              // JSONB property ordering differs; compare stable key order instead.
              const p=prior.data.payload?.origen;
              const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
              if(prior.data.accion!=="crear_pedido"||await digest(canonical(p))!==await digest(canonical(original)))throw new Error("request_id_reutilizado");
            }
            return {ok:true,repetido:true,pedido:await getOrder(prior.data.pedido_id)};
          }
          if(a.entrega==="delivery"&&(!a.direccion?.trim()||!a.direccion_confirmada))throw new Error("direccion_no_confirmada");
          const q=await quote(a.items,r);if(q.cotizacion_id!==a.cotizacion_id)throw new Error("cotizacion_desactualizada");
          return operation(a.request_id,"crear_pedido",{cliente:a.cliente,direccion:a.entrega==="retiro"?null:a.direccion,horario_entrega:a.horario_entrega||null,notas:[a.entrega==="retiro"?"Retiro en local":null,a.notas].filter(Boolean).join(" · ")||null,items:q.items,origen:original});
        }));
        server.registerTool("registrar_pago",{description:"Registrar cobro total explícitamente confirmado por el operador. No verifica movimientos bancarios.",inputSchema:z.object({request_id:requestId,id,forma_pago:z.enum(["transferencia","efectivo","tarjeta","mercado_pago","otro"]),importe:z.number().int().nonnegative(),confirmado:z.literal(true)}),annotations:write},wrap(async(a)=>{
          const p=await getOrder(a.id);if(p.total!==a.importe)throw new Error("importe_no_coincide_con_total");
          return operation(a.request_id,"registrar_pago",{id:a.id,forma_pago:a.forma_pago,importe:a.importe,confirmado:true});
        }));
        server.registerTool("cambiar_estado",{description:"Cambiar estado de un pedido real después de confirmación. Cancelar solo con rol administrador. No reabre pedidos.",inputSchema:z.object({request_id:requestId,id,estado:z.enum(["en_preparacion","listo","salio","entregado","cancelado"]),confirmado:z.literal(true)}),annotations:{...write,destructiveHint:true}},wrap(async(a)=>operation(a.request_id,"cambiar_estado",{id:a.id,estado:a.estado,confirmado:true})));
        server.registerTool("corregir_direccion",{description:"Corregir domicilio de un pedido activo tras verificar manualmente calle, altura y localidad.",inputSchema:z.object({request_id:requestId,id,direccion:z.string().min(5).max(300),confirmado:z.literal(true)}),annotations:write},wrap(async(a)=>operation(a.request_id,"corregir_direccion",{id:a.id,direccion:a.direccion,confirmado:true})));
        return server;
      });
      return handler.fetch(req);
    } catch { return json({error:"server_unavailable"},503); }
  }
));
