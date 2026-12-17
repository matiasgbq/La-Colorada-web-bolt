import { readOrderCatalog } from '../../../src/catalog.ts';
import { parseCart, quoteCart, record, uuid } from './cart.ts';

const web = ['https://lacoloradacocina.com.ar', 'https://www.lacoloradacocina.com.ar'];
const central = 'https://la-colorada-precios-local.vercel.app';
const catalogUrl = web[0] + '/catalogo.json';
const states = ['pendiente', 'whatsapp_recibido', 'sin_mensaje'];
const fields = 'id,creado_en,estado,revision,items,total';
const maxBytes = 16384;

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
    const methods = isWeb ? ['POST'] : ['GET', 'PATCH'];
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', methods.join(', '));
    headers.set('Access-Control-Allow-Headers', 'authorization, content-type');
    if (request.method === 'OPTIONS') return result(204);
    if (!methods.includes(request.method)) return result(405);
    if (!url || !service || !anon) return result(503);

    try {
      // Untrusted anonymous submissions can only create a pending, isolated copy.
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

      // Origin is not authorization. Recheck identity and membership for every read or edit.
      const authorization = request.headers.get('Authorization');
      if (!authorization?.match(/^Bearer \S+$/i)) return result(401);
      const identity = await call('/auth/v1/user', { headers: { apikey: anon, Authorization: authorization } });
      if (!identity.ok) return result(identity.status >= 500 ? 503 : 401);
      const user = await identity.json();
      if (!uuid(user.id) || user.is_anonymous || !user.email_confirmed_at) return result(403);
      const member = await call('/rest/v1/la_colorada_mcp_members?select=rol&activo=eq.true&user_id=eq.' + user.id);
      if (!member.ok) return result(503);
      const rows = await member.json();
      if (rows.length !== 1 || !['administrador', 'operador'].includes(rows[0].rol)) return result(403);

      const inbox = '/rest/v1/lc_pedidos_web?select=' + fields;
      if (request.method === 'GET') {
        const day = new URL(request.url).searchParams.get('dia');
        if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return result(400);
        const list = await call(inbox + '&dia=eq.' + day + '&order=creado_en.desc&limit=501', {
          headers: { Prefer: 'count=exact' },
        });
        if (!list.ok) return result(503);
        const orders = await list.json();
        const count = list.headers.get('content-range')?.split('/')[1];
        if (!Array.isArray(orders) || !count || Number(count) !== orders.length || orders.length > 500) return result(503);
        return result(200, orders);
      }
      const update = await limitedJson(request);
      if (!record(update) || !uuid(update.id) || typeof update.estado !== 'string' ||
          !states.includes(update.estado) || typeof update.revision !== 'number' ||
          !Number.isSafeInteger(update.revision) || update.revision < 0) return result(400);
      // Compare-and-set: a stale second screen must not overwrite another operator.
      const saved = await call(inbox + '&id=eq.' + update.id + '&revision=eq.' + update.revision, {
        method: 'PATCH', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ estado: update.estado, revision: update.revision + 1,
          revisado_por: user.id, revisado_en: new Date().toISOString() }),
      });
      if (!saved.ok) return result(503);
      const [updated] = await saved.json();
      if (!updated) return result(409);
      return result(200, updated);
    } catch {
      return result(503);
    }
  };
}
