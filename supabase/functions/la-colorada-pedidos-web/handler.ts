import { readOrderCatalog } from '../../../src/catalog.ts';
import { parseCart, quoteCart, uuid } from './cart.ts';

const web = ['https://lacoloradacocina.com.ar', 'https://www.lacoloradacocina.com.ar'];
const central = 'https://la-colorada-precios-local.vercel.app';
const catalogUrl = web[0] + '/catalogo.json';
const fields = 'id,creado_en,items,total';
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
        return result(200, { days: days.map(({ dia, carritos, importe, unidades, con_celular }) =>
          ({ dia, carritos, importe, unidades, con_celular })) });
      }
      const day = query.get('dia');
      if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return result(400);

      // Only a verified administrator can see phone numbers, addresses or CRM matches.
      // Never accept a phone lookup or a role from the caller.
      const headers = { Prefer: 'count=exact' };
      const admin = role === 'administrador';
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
