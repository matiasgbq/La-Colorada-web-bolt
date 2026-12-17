import type { CartItem, Dish } from './types.ts';
import { isPublicDish } from './catalog.ts';

export function preparePromoDish(dish: Dish, choices: Record<string, number>, catalog: Dish[]): Dish | null {
  const promo = dish.promo;
  if (!promo || !isPublicDish(dish) || !promo.pizzas.every(code => catalog.some(p => p.code === code && isPublicDish(p)))) return null;
  const entries = Object.entries(choices).filter(([, qty]) => qty !== 0).sort(([a], [b]) => a.localeCompare(b));
  if (entries.some(([code, qty]) => !/^EMP\d{3}$/.test(code) || code === 'EMP003' ||
      !Number.isSafeInteger(qty) || qty < 1 || !catalog.some(p => p.code === code && isPublicDish(p))) ||
      entries.reduce((sum, [, qty]) => sum + qty, 0) !== promo.empanadas) return null;
  const regular = promo.pizzas.reduce((sum, code) => sum + (catalog.find(p => p.code === code)?.price ?? 0), 0) +
    entries.reduce((sum, [code, qty]) => sum + qty * (catalog.find(p => p.code === code)?.price ?? 0), 0);
  if (regular !== promo.regularPrice) return null;
  const flavors = entries.map(([code, qty]) => qty + '× ' + catalog.find(p => p.code === code)!.name).join(', ');
  return { ...dish, id: dish.id + '~' + entries.map(([code, qty]) => code + ':' + qty).join(','), name: dish.name + (flavors ? ' (' + flavors + ')' : ''), promoChoices: Object.fromEntries(entries) };
}

export function reconcileCart(items: CartItem[], catalog: Dish[]) {
  const changes: string[] = [];
  const next: CartItem[] = [];
  for (const item of items) {
    if (item.dish.promo || item.dish.id.includes('~')) {
      const parent = catalog.find(d => d.id === item.dish.id.split('~')[0] && d.code === item.dish.code);
      const dish = parent && preparePromoDish(parent, item.dish.promoChoices ?? {}, catalog);
      if (!dish || !Number.isSafeInteger(item.qty) || item.qty <= 0 || dish.id !== item.dish.id) {
        changes.push(item.dish.name + ': la promoción o sus gustos cambiaron; volvé a elegirla.');
        continue;
      }
      if (dish.price !== item.dish.price || dish.name !== item.dish.name || dish.desc !== item.dish.desc) changes.push(dish.name + ': se actualizó la promoción. Revisá el pedido.');
      next.push({ dish, qty: item.qty });
      continue;
    }
    const [parentId, addonCode, extra] = item.dish.id.split('+');
    const current = catalog.find((dish) => dish.id === parentId && dish.code === item.dish.code);
    if (!current || !isPublicDish(current) || extra ||
        !Number.isSafeInteger(item.qty) || item.qty <= 0 ||
        (addonCode && current.saladAddon?.code !== addonCode)) {
      changes.push(`${item.dish.name}: ya no está disponible y se quitó del pedido.`);
      continue;
    }
    const dish = prepareCartDish(current, !!addonCode);
    if (dish.price !== item.dish.price) {
      changes.push(`${dish.name}: el precio cambió de $${item.dish.price.toLocaleString('es-AR')} a $${dish.price.toLocaleString('es-AR')}.`);
    } else if (dish.name !== item.dish.name || dish.desc !== item.dish.desc) {
      changes.push(`${dish.name}: se actualizó la información del plato.`);
    }
    next.push({ dish, qty: item.qty });
  }
  return { items: next, changes };
}

/** The addon travels with its tart, including quantity, removal and order text. */
export function prepareCartDish(dish: Dish, withSalad = false): Dish {
  if (!withSalad || !dish.saladAddon) return dish;
  return {
    ...dish,
    id: `${dish.id}+${dish.saladAddon.code}`,
    name: `${dish.name} + ensalada`,
    price: dish.price + dish.saladAddon.price,
    saladAddon: undefined,
  };
}

export function addCartItem(items: CartItem[], dish: Dish): CartItem[] {
  const found = items.some((item) => item.dish.id === dish.id);
  return found
    ? items.map((item) => item.dish.id === dish.id ? { ...item, qty: item.qty + 1 } : item)
    : [...items, { dish, qty: 1 }];
}

export function setCartQuantity(items: CartItem[], id: string, qty: number): CartItem[] {
  return qty <= 0
    ? items.filter((item) => item.dish.id !== id)
    : items.map((item) => item.dish.id === id ? { ...item, qty } : item);
}

export function cartTotals(items: CartItem[]) {
  return items.reduce((acc, item) => ({
    count: acc.count + item.qty,
    total: acc.total + item.qty * item.dish.price,
  }), { count: 0, total: 0 });
}

export function buildOrderText(items: CartItem[]) {
  const lines = items.map((item) =>
    `• ${item.dish.name}${item.dish.includesSalad ? ' (con ensalada)' : ''} x${item.qty} — $${(item.dish.price * item.qty).toLocaleString('es-AR')}`,
  );
  return ['Hola La Colorada! Quiero hacer este pedido:', '', ...lines, '',
    `Total: $${cartTotals(items).total.toLocaleString('es-AR')}`, '',
    'Gracias!',
  ].join('\n');
}
