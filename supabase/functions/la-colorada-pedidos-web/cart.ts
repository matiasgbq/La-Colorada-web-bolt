import { prepareCartDish, preparePromoDish } from '../../../src/cart-items.ts';
import type { Dish } from '../../../src/types.ts';

export function record(input: unknown): input is Record<string, unknown> {
  return !!input && typeof input === 'object' && !Array.isArray(input);
}

export function uuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function parseCart(body: unknown) {
  if (!record(body) || !uuid(body.id) ||
      Object.keys(body).some(key => !['id', 'items', 'celular', 'direccion'].includes(key)) ||
      (body.celular !== undefined && (typeof body.celular !== 'string' || !/^\+?\d{10,16}$/.test(body.celular))) ||
      (body.direccion !== undefined && (!body.celular || typeof body.direccion !== 'string' || body.direccion.length > 180)) ||
      !Array.isArray(body.items) || !body.items.length || body.items.length > 100) return null;

  const items = [];
  for (const line of body.items) {
    if (!record(line) || Object.keys(line).some(k => !['code', 'qty', 'price', 'addon', 'choices'].includes(k))) return null;
    const { code, qty, price, addon, choices } = line;
    if (typeof code !== 'string' || !/^[A-Z]{3}\d{3}$/.test(code) ||
        typeof qty !== 'number' || !Number.isSafeInteger(qty) || qty < 1 || qty > 200 ||
        typeof price !== 'number' || !Number.isSafeInteger(price) || price < 1 ||
        (addon !== undefined && (typeof addon !== 'string' || !/^[A-Z]{3}\d{3}$/.test(addon))) ||
        (choices !== undefined && (!record(choices) || Object.entries(choices).some(([k, v]) =>
          !/^EMP\d{3}$/.test(k) || typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1)))) return null;
    items.push({ code, qty, price, addon, choices: choices as Record<string, number> | undefined });
  }
  return {
    id: body.id, items,
    celular: body.celular ?? null,
    direccion: typeof body.direccion === 'string'
      ? body.direccion.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim() || null : null,
  };
}

// Only catalog-derived descriptions and amounts may reach storage.
export function quoteCart(cart: NonNullable<ReturnType<typeof parseCart>>, catalog: Dish[]) {
  const used = new Set<string>();
  const items = [];
  let total = 0;
  for (const { code, qty, price, addon, choices } of cart.items) {
    const dish = catalog.find(d => d.code === code);
    if (!dish || (addon && dish.saladAddon?.code !== addon) || (choices && !dish.promo)) return null;
    const prepared = dish.promo
      ? preparePromoDish(dish, choices ?? {}, catalog)
      : prepareCartDish(dish, !!addon);
    if (!prepared || used.has(prepared.id) || prepared.price !== price) return null;
    used.add(prepared.id);
    items.push({
      codigo: code, cantidad: qty, precio_unitario: prepared.price,
      descripcion: prepared.name + (prepared.includesSalad ? ' (con ensalada)' : ''),
      adicional: addon, gustos: prepared.promoChoices,
    });
    total += prepared.price * qty;
  }
  if (!Number.isSafeInteger(total) || total > 2147483647) return null;
  return {
    p_id: cart.id, p_items: items, p_total: total,
    p_celular: cart.celular, p_direccion: cart.direccion,
  };
}
