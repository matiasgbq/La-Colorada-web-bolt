import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { historyFor } from '../tools/precios-local/web-history.js';
import catalogApi from '../tools/precios-local/api/catalog.js';

// Use the same production catalog fixture as verify:full. Never contact external services.
const catalog = JSON.parse(readFileSync('.verify-dist/full/catalogo.json', 'utf8'));
const publicItems = catalog.categories.flatMap(c => c.items);
const dish = code => publicItems.find(i => i.code === code);
const web = 'https://lacoloradacocina.com.ar';
const central = 'https://la-colorada-precios-local.vercel.app';
const id = '1234abcd-1234-4567-b123-123456789012';
const operator = '8910abcd-1234-4567-b123-123456789012';
const body = { id, items: [
  { code: 'TAR001', addon: 'ADI001', price: dish('TAR001').price + dish('TAR001').addons[0].price, qty: 2 },
  { code: 'PRO001', choices: { EMP001: 6 }, price: dish('PRO001').price, qty: 1 },
] };
const server = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
});
try {
  const { createHandler } = await server.ssrLoadModule('/supabase/functions/la-colorada-pedidos-web/handler.ts');
  const calls = [];
  let role = 'operador', fail = false, truncated = false;
  const contact = { celular: '+5491100000101', direccion: 'Ejemplo 101, Béccar' };
  const prior = { ...contact, fichas: 1, entregados: 1, destino_pedido: ' EJEMPLO 101, beccar. ' };
  assert.equal(historyFor(prior).match, 'same');
  assert.equal(historyFor({ ...prior, direccion: 'Ejemplo 101, Béccar, 2 B' }).match, 'different');
  assert.equal(historyFor({ ...prior, destino_pedido: 'Retiro' }).match, null);
  assert.equal(historyFor({ ...prior, fichas: 2 }).previous, undefined);
  assert.equal(historyFor({ ...prior, fichas: 0, entregados: null }).kind, 'none');
  const earlier = historyFor({ ...contact, fichas: 0, carritos_previos: 1, destino_web: contact.direccion });
  assert.equal(earlier.kind, 'web');
  assert.equal(earlier.match, 'same');
  const saved = [];
  const upstream = async (url, init) => {
    calls.push(url);
    if (url === web + '/catalogo.json') {
      assert.ok(!init.headers);
      return Response.json(catalog, { status: fail ? 503 : 200 });
    }
    if (url.endsWith('/auth/v1/user')) {
      assert.equal(init.headers.Authorization, 'Bearer test-user');
      assert.equal(init.headers.apikey, 'test-public');
      return Response.json({ id: operator, email_confirmed_at: '2026-12-01' });
    }
    assert.equal(init.headers.Authorization, 'Bearer test-server');
    if (url.endsWith('/rpc/lc_registrar_carrito_web')) {
      const data = JSON.parse(init.body);
      saved.push(data);
      assert.equal(data.p_id, id);
      assert.equal(data.p_total, body.items[0].price * 2 + body.items[1].price);
      assert.match(data.p_items[0].descripcion, /ensalada/);
      assert.match(data.p_items[1].descripcion, /Carne Suave/);
      assert.deepEqual(data.p_items[1].gustos, { EMP001: 6 });
      return new Response(null, { status: 204 });
    }
    if (url.includes('/la_colorada_mcp_members?')) {
      assert.ok(url.endsWith('activo=eq.true&user_id=eq.' + operator));
      return Response.json(role ? [{ rol: role }] : []);
    }
    if (url.includes('/rpc/lc_historial_carritos_web?')) {
      assert.equal(role, 'administrador');
      assert.deepEqual(JSON.parse(init.body), { p_dia: '2026-12-17' });
      return Response.json([prior], { headers: { 'Content-Range': '0-0/1' } });
    }
    assert.ok(url.includes('/lc_pedidos_web?select=id,creado_en,items,total&'));
    assert.match(url, /dia=eq.2026-12-17&order=creado_en.desc/);
    return Response.json([{ id }], { headers: { 'Content-Range': truncated ? '0-0/3' : '0-0/1' } });
  };
  const handle = createHandler({ url: 'https://api.invalid', service: 'test-server', anon: 'test-public' }, upstream);
  function request(origin, method, data, signed = false) {
    const headers = { Origin: origin };
    if (signed) headers.Authorization = 'Bearer test-user';
    return handle(new Request('https://api.invalid/functions/v1/la-colorada-pedidos-web?dia=2026-12-17', {
      method, headers, body: data === undefined ? undefined : JSON.stringify(data),
    }));
  }
  const post = data => request(web, 'POST', data);
  const read = () => request(central, 'GET', undefined, true);
  const patch = data => request(central, 'PATCH', data, true);
  const review = { id, estado: 'recibido' };
  assert.equal((await request(web, 'GET')).status, 405);
  assert.equal((await request(web, 'PATCH', review)).status, 405);
  assert.equal((await request('https://preview.invalid', 'POST', body)).status, 403);
  assert.equal((await request(central, 'GET')).status, 401);
  assert.equal((await request(central, 'PATCH', review)).status, 405);
  for (const invalid of [null, { id, items: [] }, { ...body, direccion: 'privado' },
    { ...body, ...contact, notas: 'privado' }, { ...body, celular: 'texto libre' },
    { ...body, ...contact, direccion: 'x'.repeat(181) }, { ...body, pago: 'privado' }, { ...body, estado: 'recibido' }, { ...body, id: 'abc' }, 'x'.repeat(17000),
    ...[{ qty: -1 }, { qty: 0.5 }, { notas: 'privado' }, { choices: { texto: 2 } }]
      .map(extra => ({ id, items: [{ ...body.items[0], ...extra }] }))]) {
    assert.equal((await post(invalid)).status, 400);
  }
  assert.deepEqual(calls, []);
  assert.equal((await post(body)).status, 204);
  assert.equal((await post(body)).status, 204);
  const withContact = await post({ ...body, ...contact });
  assert.equal(withContact.status, 204);
  assert.equal(await withContact.text(), '');
  assert.equal(saved[0].p_celular, null);
  assert.equal(saved[0].p_direccion, null);
  assert.equal(saved[2].p_celular, contact.celular);
  assert.equal(saved[2].p_direccion, contact.direccion);
  assert.ok(!calls.some(url => url.includes('0101') || url.includes('historial')));
  for (const invalid of [
    [{ ...body.items[0], price: 1 }], [{ ...body.items[0], code: 'ZZZ099' }],
    [{ ...body.items[0], addon: 'ADI002' }], [body.items[0], body.items[0]],
    [{ ...body.items[1], choices: { EMP003: 6 } }], [{ ...body.items[1], choices: { EMP001: 2 } }],
  ]) assert.equal((await post({ id, items: invalid })).status, 422);
  fail = true;
  assert.equal((await post(body)).status, 503);
  assert.equal(calls.filter(url => url.includes('/rpc/')).length, 3);
  role = null;
  assert.equal((await read()).status, 403);
  role = 'operador';
  assert.deepEqual(await (await read()).json(), { admin: false, orders: [{ id }] });
  assert.ok(!calls.some(url => url.includes('lc_historial_carritos_web')));
  truncated = true;
  assert.equal((await read()).status, 503);
  role = 'administrador';
  assert.deepEqual(await (await read()).json(), { admin: true, orders: [prior] });
  assert.equal((await patch(review)).status, 405);
  assert.ok(!calls.some(url => url.includes('la_colorada_pedidos') || url.includes('la_colorada_pedido_')));
} finally {
  await server.close();
}

// Also exercise the Central's independent price endpoint against the same fixture.
const originalFetch = globalThis.fetch;
try {
  const res = { setHeader() {}, status(n) { this.code = n; return this; }, json(value) { this.data = value; } };
  globalThis.fetch = async () => Response.json(catalog);
  await catalogApi({}, res);
  assert.equal(res.code, 200);
  const tart = res.data.flatMap(c => c.items).find(i => i.code === 'TAR001');
  assert.equal(tart.price + tart.addons[0].price, body.items[0].price);
  globalThis.fetch = async () => new Response(null, { status: 503 });
  await catalogApi({}, res);
  assert.equal(res.code, 502);
} finally {
  globalThis.fetch = originalFetch;
}
console.log('OK: historial web, precios, celular, CRM, comparación de domicilio, privacidad y permisos.');
