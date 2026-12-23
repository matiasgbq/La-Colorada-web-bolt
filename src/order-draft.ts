import { isPublicDish } from './catalog.ts';
import { prepareCartDish, preparePromoDish, cartTotals } from './cart-items.ts';
import type { CartItem, Dish } from './types.ts';

const invalid = 'Revisá los platos y cantidades. Usá la carta si el enlace quedó desactualizado.';
const clean = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const numbers = new Map(['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce'].map((n,i) => [n,String(i)]));

export function fromSpeech(input: string, catalog: Dish[]) {
  if (input.length > 500 || /[+-]\d|\d[.,]\d/.test(input)) throw Error(invalid);
  const text = clean(input).replace(/^(hola[, ]+)?(quiero|dame|me das|agrega|quisiera|traeme)\s+/, '')
    .replace(/[.?!, ]+$/, '').replace(/\s+por favor$/, '')
    .replace(/\bmedia docena de\b/g,'6').replace(/\b(?:una )?docena de\b/g,'12')
    .replace(/\b(una?|uno)\b/g,'1').replace(/[a-z]+/g, word => numbers.get(word) ?? word)
    .replace(/\b(muzzas?|muzas?|mozzarella|muzzarellas)\b/g,'muzzarella')
    .replace(/\b(milas?|milamesas?|milanesas)\b/g,'milanesa')
    .replace(/\bnapolitanas\b/g,'napolitana').replace(/\bempas?\b/g,'empanadas').replace(/\bpicantes\b/g,'picante')
    .replace(/\s+/g,' ');
  let emp = false;
  let expected = 0;
  let counted = 0;
  const parts = text.split(/\s*(?:[,;:]\s*(?:y )?| y | )(?=\d+ )/);
  const lines: string[] = [];
  for (const part of parts) {
    const [,qty = '1',raw] = /^(?:(\d+) )?(.+)$/.exec(part) ?? [];
    if (!raw || !/^[1-9]\d?$/.test(qty)) throw Error(invalid);
    if (/^empanadas?$/.test(raw)) {
      if (expected || counted) throw Error(invalid);
      expected = Number(qty);
      emp = true;
      continue;
    }
    const salad = raw.endsWith(' con ensalada');
    const name = raw.replace(/ con ensalada$/, '').replace(/^pizzas? (de )?/, '').replace(/^empanadas? /,'').replace(/^de /,'')
      .replace(/^milanesa napolitana$/, 'milanesa a la napolitana')
      .replace(/^milanesa de ternera$/, 'milanesa de ternera al horno');
    emp = /^empanadas? /.test(raw) || (emp && !/^(pizza|milanesa|tarta|ensalada|medallon|muzzarella)/.test(raw));
    const prefix: string = emp ? 'EMP' : /^pizzas? /.test(raw) || name === 'muzzarella' ? 'PIZ' : '';
    const options = catalog.filter(d => isPublicDish(d) && !d.promo && d.code.startsWith(prefix));
    const exact = options.filter(d => clean(d.name) === name);
    const matches = exact.length ? exact : options.filter(d => {
      const words = clean(d.name).split(' ');
      return name.split(' ').every(w => words.includes(w));
    });
    if (matches.length !== 1 || (salad && !matches[0].saladAddon)) {
      throw Error(matches.length > 1 ? '¿Cuál preferís? ' + matches.slice(0,3).map(d => d.name).join(' · ') + '. Precisá el plato.'
        : 'No pude identificar “' + part + '”. Indicá cantidad y nombre de la carta. Para mitades o cambios, consultá al local.');
    }
    const dish = matches[0];
    emp = dish.code.startsWith('EMP');
    if (emp) counted += Number(qty);
    lines.push(dish.code + (salad ? '+' + dish.saladAddon!.code : '') + ':' + qty);
  }
  if (expected && counted !== expected) throw Error('¿De qué gustos? Elegiste ' + counted + ' de ' + expected + ' empanadas.');
  return 'v1,' + lines.join(',');
}

export function quoteDraft(value: string, catalog: Dish[]) {
  if (value.length > 1200 || !value.startsWith('v1,')) throw Error(invalid);
  const items: CartItem[] = [];
  for (const line of value.slice(3).split(',')) {
    const match = /^([A-Z]{3}\d{3})(?:\+([A-Z]{3}\d{3}))?:([1-9]\d?)$/.exec(line);
    if (!match) throw Error(invalid);
    const [, code, addon, qty] = match;
    const base = catalog.find(d => d.code === code && isPublicDish(d));
    if (!base || base.promo || (addon && base.saladAddon?.code !== addon)) throw Error(invalid);
    if (/berenjena.*zucchini/i.test(base.name + ' ' + base.desc)) throw Error('Confirmá la elección del vegetal con el local antes de sumar este plato.');
    const dish = prepareCartDish(base, !!addon);
    const prev = items.find(i => i.dish.id === dish.id);
    if (prev) prev.qty += Number(qty);
    else items.push({ dish, qty: Number(qty) });
  }
  const { count, total } = cartTotals(items);
  if (!count || count > 99) throw Error(invalid);
  // Only substitute a promotion if it covers the entire selection exactly.
  const pizzas = items.filter(i => i.dish.code.startsWith('PIZ')).flatMap(i => Array(i.qty).fill(i.dish.code)).sort();
  const flavors = items.filter(i => i.dish.code.startsWith('EMP'));
  if (flavors.length + items.filter(i => i.dish.code.startsWith('PIZ')).length === items.length) {
    for (const candidate of catalog) {
      if (!candidate.promo || candidate.price >= total || [...candidate.promo.pizzas].sort().join() !== pizzas.join()) continue;
      const promo = preparePromoDish(candidate, Object.fromEntries(flavors.map(i => [i.dish.code,i.qty])), catalog);
      if (promo) return { items: [{ dish: promo, qty: 1 }], total: promo.price, savings: total - promo.price };
    }
  }
  return { items, total, savings: 0 };
}
