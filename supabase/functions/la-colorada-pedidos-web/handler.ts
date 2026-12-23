import { readOrderCatalog } from '../../../src/catalog.ts';
import { record, parseCart, quoteCart, uuid } from './cart.ts';

const web = ['https://lacoloradacocina.com.ar', 'https://www.lacoloradacocina.com.ar'];
const central = 'https://la-colorada-precios-local.vercel.app';
const catalogUrl = web[0] + '/catalogo.json';
const fields = 'id,creado_en,items,total';
const maxBytes = 16384;
const pageSize = 500;
const qaId = '6db664bf-74ea-440e-a355-9ef30e9597ed'; // Controlled capture documented in #161.

function validDate(value: string | null): value is string {
  return !!value && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function historyRange(query: URLSearchParams) {
  const from = query.get('desde'), to = query.get('hasta'), raw = query.get('offset') ?? '0';
  if (query.has('dia') || query.getAll('desde').length !== 1 || query.getAll('hasta').length !== 1 ||
      query.getAll('offset').length > 1 || !validDate(from) || !validDate(to) || from > to ||
      Date.parse(to) - Date.parse(from) >= 366 * 86400000 || !/^(0|[1-9]\d{0,8})$/.test(raw)) return null;
  return { from, to, offset: Number(raw) };
}

async function limitedJson(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > maxBytes) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, size);
    size += value.length;
  }
  try { return JSON.parse(new TextDecoder().decode(bytes.subarray(0, size))); }
  catch { return null; }
}

type Settings = { url: string; service: string; anon: string };

// Use the verified provider identity returned by Auth, never editable user_metadata.
function googleEmail(user: { email?: string; identities?: unknown }) {
  if (typeof user.email !== 'string' || !Array.isArray(user.identities)) return null;
  const email = user.email.toLowerCase();
  return user.identities.some(i => i?.provider === 'google' && i.identity_data?.email_verified === true &&
    typeof i.identity_data.email === 'string' && i.identity_data.email.toLowerCase() === email)
    ? email : null;
}

export function createHandler({ url, service, anon }: Settings, send = fetch) {
  function call(path: string, init: RequestInit = {}) {
    return send(url + path, {
      ...init,
      headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(6000), redirect: 'error',
    });
  }

  return async (request: Request) => {
    const origin = request.headers.get('Origin') ?? '';
    const isWeb = web.includes(origin);
    const headers = new Headers({ 'Cache-Control': 'no-store', 'Vary': 'Origin' });
    const result = (status: number, data?: unknown) => data === undefined
      ? new Response(null, { status, headers }) : Response.json(data, { status, headers });
    if (!isWeb && origin !== central) return result(403);
    const methods = isWeb ? ['POST'] : ['GET'];
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', methods.join(', '));
    headers.set('Access-Control-Allow-Headers', 'authorization, content-type');
    if (request.method === 'OPTIONS') return result(204);
    if (!methods.includes(request.method)) return result(405);
    if (!url || !service || !anon) return result(503);

    try {
      // Untrusted anonymous submissions can only create an isolated history entry.
      if (isWeb && new URL(request.url).searchParams.get('vista') === 'recorrido') {
        const event = await limitedJson(request);
        if (!record(event) || !uuid(event.journey) ||
          typeof event.origin !== 'string' || !['manual','voice','text','link'].includes(event.origin) ||
          typeof event.stage !== 'string' || !['start','review','click'].includes(event.stage) ||
          Object.keys(event).some(k => !['journey','origin','stage','reference'].includes(k)) ||
          (event.stage === 'click' ? !uuid(event.reference) : 'reference' in event)) return result(400);
        const write = await call('/rest/v1/rpc/lc_medicion_guardar', {
          method: 'POST', body: JSON.stringify({ p_id: event.journey, p_origen: event.origin,
            p_etapa: event.stage, p_web: event.reference ?? null }),
        });
        return result(write.ok ? 204 : 503);
      }
      if (isWeb) {
        const cart = parseCart(await limitedJson(request));
        if (!cart) return result(400);
        const source = await send(catalogUrl, { cache: 'no-store', signal: AbortSignal.timeout(6000), redirect: 'error' });
        if (!source.ok) return result(503);
        const quote = quoteCart(cart, readOrderCatalog(await source.json()));
        if (!quote) return result(422);
        const saved = await call('/rest/v1/rpc/lc_registrar_carrito_web', {
          method: 'POST', body: JSON.stringify(quote),
        });
        return result(saved.ok ? 204 : 503);
      }

      // Origin is not authorization. Recheck identity and membership for every read.
      const authorization = request.headers.get('Authorization');
      if (!authorization?.match(/^Bearer \S+$/i)) return result(401);
      const identity = await call('/auth/v1/user', { headers: { apikey: anon, Authorization: authorization } });
      if (!identity.ok) return result(identity.status >= 500 ? 503 : 401);
      const user = await identity.json();
      if (!uuid(user.id) || user.is_anonymous || !user.email_confirmed_at) return result(403);
      const member = await call('/rest/v1/rpc/lc_rol_historial_web', {
        method: 'POST', body: JSON.stringify({ p_usuario: user.id, p_google_email: googleEmail(user) }),
      });
      if (!member.ok) return result(503);
      const role = await member.json();
      if (role !== 'administrador' && role !== 'operador') return result(403);

      const query = new URL(request.url).searchParams;
      if (query.get('vista') === 'metricas') {
        if (role !== 'administrador') return result(403);
        const stats = await call('/rest/v1/rpc/lc_resumen_carritos_web', { method: 'POST', body: '{}' });
        if (!stats.ok) return result(503);
        const days = await stats.json();
        if (!Array.isArray(days) || !days.length || days.length > 59) return result(503);
        let journeys;
        if (query.get('recorrido') === '1') {
          journeys = null;
          try {
            const response = await call('/rest/v1/rpc/lc_medicion_resumen', { method: 'POST', body: '{}' });
            const rows = response.ok ? await response.json() : null;
            if (Array.isArray(rows) && rows.length <= 236) {
              journeys = rows.map(({ dia, origen, iniciados, revisados, clics, abandonados, registrados, vinculados, aceptados, entregados }) =>
                ({ dia, origen, iniciados, revisados, clics, abandonados, registrados, vinculados, aceptados, entregados }));
            }
          } catch { /* Keep the existing history usable during a partial rollout. */ }
        }
        return result(200, { journeys, days: days.map(({ dia, carritos, importe, unidades, con_celular }) =>
          ({ dia, carritos, importe, unidades, con_celular })) });
      }
      // Only a verified administrator can see phone numbers, addresses or CRM matches.
      // Never accept a phone lookup or a role from the caller.
      const headers = { Prefer: 'count=exact' };
      const admin = role === 'administrador';
      if (query.has('desde') || query.has('hasta') || query.has('offset')) {
        const range = historyRange(query);
        if (!range) return result(400);
        const { from, to, offset } = range;
        // Apply the same QA filter before counting or paginating for both roles.
        const page = 'id=neq.' + qaId + '&order=creado_en.desc,id.desc&limit=' + pageSize + '&offset=' + offset;
        const list = admin
          ? await call('/rest/v1/rpc/lc_historial_carritos_rango?' + page, {
            method: 'POST', headers, body: JSON.stringify({ p_desde: from, p_hasta: to }),
          })
          : await call('/rest/v1/lc_pedidos_web?select=' + fields + '&dia=gte.' + from + '&dia=lte.' + to +
            '&' + page, { headers });
        if (!list.ok) return result(503);
        const rows = await list.json();
        const contentRange = list.headers.get('content-range');
        const total = Number(contentRange?.split('/')[1]);
        if (!Array.isArray(rows) || !Number.isSafeInteger(total) || total < 0 ||
            rows.length !== Math.min(pageSize, total - offset)) return result(503);
        const end = offset + rows.length;
        const bounds = rows.length ? offset + '-' + (end - 1) : '*';
        if (contentRange !== bounds + '/' + total) return result(503);
        const orders = admin ? rows : rows.map(({ id, creado_en, items, total }) => ({ id, creado_en, items, total }));
        return result(200, { admin, orders, total, nextOffset: end < total ? end : null });
      }
      const day = query.get('dia');
      if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return result(400);
      const list = admin
        ? await call('/rest/v1/rpc/lc_historial_carritos_web?limit=501', {
          method: 'POST', headers, body: JSON.stringify({ p_dia: day }),
        })
        : await call('/rest/v1/lc_pedidos_web?select=' + fields + '&dia=eq.' + day +
          '&order=creado_en.desc&limit=501', { headers });
      if (!list.ok) return result(503);
      const orders = await list.json();
      const count = list.headers.get('content-range')?.split('/')[1];
      if (!Array.isArray(orders) || !count || Number(count) !== orders.length || orders.length > 500) return result(503);
      return result(200, { admin, orders });
    } catch {
      return result(503);
    }
  };
}
