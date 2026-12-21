import assert from 'node:assert/strict';
import { cartRange, readCartRange, summarizeCarts } from '../tools/precios-local/cart-history.js';

assert.deepEqual(cartRange('1','2026-12-21'), { from:'2026-12-21', to:'2026-12-21' });
assert.deepEqual(cartRange('7','2027-01-02'), { from:'2026-12-27', to:'2027-01-02' });
assert.deepEqual(cartRange('28','2028-03-01'), { from:'2028-02-03', to:'2028-03-01' });
for (const day of ['2026-12-21','2026-12-27']) {
  assert.deepEqual(cartRange('week',day), { from:'2026-12-14', to:'2026-12-20' });
}

function batch(ids, total, nextOffset, admin = true) {
  const orders = ids.map(id => ({
    id: String(id), total: 1250, items: [], creado_en: '2026-12-18T14:45:20Z',
    ...(admin && id < 3 ? { celular:'1100000000', direccion:'Calle 12', fichas:1, entregados:1, destino_pedido:'calle 12' } : {}),
  }));
  return { admin, orders, total, nextOffset };
}

const offsets = [];
const full = await readCartRange(async offset => {
  offsets.push(offset);
  return offset ? batch([3],3,null) : batch([1,2],3,2);
});
assert.deepEqual(offsets,[0,2]);
assert.deepEqual(summarizeCarts(full.rows,true), { count:3, phones:1, missing:1, repeat:2, same:2, amount:3750 });
const operator = await readCartRange(async () => batch([1,2],2,null,false));
assert.deepEqual(summarizeCarts(operator.rows,false), { count:2, amount:2500 });
assert.deepEqual((await readCartRange(async () => batch([],0,null))).rows,[]);

let calls = 0;
const updated = await readCartRange(async offset => {
  calls++;
  if (calls < 3) return offset ? batch([1],3,null) : batch([2],2,1);
  return offset ? batch([1],3,null) : batch([3,2],3,2);
});
assert.equal(calls,4);
assert.equal(updated.rows.length,3);
await assert.rejects(readCartRange(async offset => offset ? batch([1],2,null) : batch([1],2,1)));
await assert.rejects(readCartRange(async offset => offset ? batch([2],2,null,false) : batch([1],2,1)));
await assert.rejects(readCartRange(async () => batch([1],2,null)));
await assert.rejects(readCartRange(async () => batch([1],2,0)));
await assert.rejects(readCartRange(async () => batch([1,1],2,null)));
console.log('OK: historial por fechas, permisos, celulares distintos, relectura por concurrencia y paginación completa.');
