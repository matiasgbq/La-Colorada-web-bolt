import { isPublicDish } from './catalog.ts';
import { prepareCartDish, preparePromoDish, cartTotals } from './cart-items.ts';
import type { CartItem, Dish } from './types.ts';

const invalid = 'Revisá los platos y cantidades. Usá la carta si el enlace quedó desactualizado.';
const clean = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const numbers = new Map(['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce'].map((n,i) => [n,String(i)]));

type Choice = { label: string; input: string | null };
export class Clarification extends Error {
  constructor(message: string, readonly choices: Choice[]) { super(message); }
}

// Allow one typo or transposition only as a suggestion, never as a silent substitution.
function similar(a: string, b: string) {
  if (a.length < 5 || Math.abs(a.length-b.length)>1) return false;
  let i=0;
  while (i<a.length && a[i]===b[i]) i++;
  if (a.length!==b.length) return a.slice(i+Number(a.length>b.length))===b.slice(i+Number(b.length>a.length));
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}

export const halves = 'Para una pizza mitad y mitad, consultá disponibilidad y precio con el local. Podés editar el pedido acá.';

export function fromSpeech(input: string, catalog: Dish[]) {
  if (input.length > 500 || /[+-]\d|\d[.,]\d/.test(input)) throw Error(invalid);
  const text = clean(input).replace(/[¿¡]/g,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:hola|buen dia|buenas noches|buenas tardes|buenas)[, .]+)+/, '')
    .replace(/^(?:(?:te )?(?:quiero|quisiera|queria|me gustaria|puedo) (?:pedir(?:te)? )?|(?:me (?:das|darias|mandas|traes|preparas|armas|podes (?:dar|mandar|preparar|traer))|dame|agrega(?:me)?|traeme|mandame|pone(?:me)?|hace(?:me)?|te pido) )/, '')
    .replace(/[.?!, ]+$/, '').replace(/(?:[, ]+(?:por favor|porfa|gracias))+$/, '')
    .replace(/\by (?:la )?otra /g,'y 1 ')
    .replace(/\bnapos?\b/g,'napolitana')
    .replace(/\bprovolon\b/g,'provolone')
    .replace(/\b(?:mosa|musa|musarela|muzarela|mozzarela|muzarella)\b/g,'muzzarella')
    .replace(/\b(?:4|cuatro) quesos\b/g,'cuatroquesos')
    .replace(/\bmedia docena de\b/g,'6').replace(/\b(?:una )?docena de\b/g,'12')
    .replace(/\b(una?|uno)\b/g,'1').replace(/[a-z]+/g, word => numbers.get(word) ?? word)
    .replace(/\b(muzzas?|muzas?|mozzarella|muzzarellas)\b/g,'muzzarella')
    .replace(/\b(milas?|milamesas?|milanesas)\b/g,'milanesa')
    .replace(/^2 pizzas[, :]+1 (?:pizza )?(?:de )?(.+?)(?:,? y |, )1 (?:pizza )?(?:de )?/, '1 pizza $1 y 1 pizza ')
    .replace(/\bnapolitanas\b/g,'napolitana').replace(/\bempas?\b/g,'empanadas').replace(/\bpicantes\b/g,'picante')
    .replace(/\s+/g,' ');
  if (/\b(mitad|mitades|media|medio)\b/.test(text)) throw Error(halves);
  const available = catalog.filter(d => isPublicDish(d) && !d.promo);
  const pizza = (flavor: string) => available.find(d => d.code.startsWith('PIZ') &&
    clean(d.name)===flavor.trim().replace(/^(?:pizza )?(?:de )?/, ''));
  let emp = false;
  let expected = 0;
  let counted = 0;
  const parts = text.split(/\s*(?:[,;:]\s*(?:y )?| y | )(?=\d+ )/);
  const lines: string[] = [];
  partsLoop: for (let index=0; index<parts.length; index++) {
    const part = parts[index];
    const replace = (phrase: string) => parts.map((p,i) => i===index ? phrase : p).join(', ');

    const [,qty = '1',raw] = /^(?:(\d+) )?(.+)$/.exec(part) ?? [];
    if (!raw || !/^[1-9]\d?$/.test(qty)) throw Error(invalid);
    if (/^empanadas?$/.test(raw)) {
      if (expected || counted) throw Error(invalid);
      expected = Number(qty);
      emp = true;
      continue;
    }
    const salad = raw.endsWith(' con ensalada');
    const name = raw.replace(/cuatroquesos/g,'4 quesos').replace(/ con ensalada$/, '').replace(/^pizzas? (de )?/, '').replace(/^empanadas? /,'').replace(/^de /,'')
      .replace(/^milanesa napolitana$/, 'milanesa a la napolitana')
      .replace(/^milanesa de ternera$/, 'milanesa de ternera al horno');
    emp = /^empanadas? /.test(raw) || (emp && !/^(pizza|milanesa|tarta|ensalada|medallon|muzzarella)/.test(raw));
    const prefix: string = emp ? 'EMP' : /^pizzas? /.test(raw) || name === 'muzzarella' ? 'PIZ' : '';
    const options = available.filter(d => d.code.startsWith(prefix));
    const exact = options.filter(d => clean(d.name) === name);
    // Resolve whole names first, then look for two complete pizza names.
    if (!emp && !salad && !exact.length && Number(qty)<=2) {
      for (const split of Array.from(name.matchAll(/ y |,\s*/g))) {
        const left = pizza(name.slice(0,split.index));
        const right = pizza(name.slice(split.index!+split[0].length));
        if (!left || !right || left.code===right.code) continue;
        if (qty==='2' && /^pizzas /.test(raw)) {
          lines.push(left.code+':1',right.code+':1');
          continue partsLoop;
        }
        if (qty!=='1') break;
        throw new Clarification('Entendí ' + left.name + ' y ' + right.name + '. ¿Cómo lo armamos?', [
          {label:'Dos pizzas, una de cada gusto',input:replace('1 pizza '+left.name+' y 1 pizza '+right.name)},
          {label:'Una mitad y mitad',input:null},
        ]);
      }
    }
    const matches = exact.length ? exact : options.filter(d => {
      const words = clean(d.name).split(' ');
      return name.split(' ').every(w => words.includes(w));
    });
    if (matches.length !== 1 || (salad && !matches[0].saladAddon)) {
      const candidates = matches.length ? matches : options.filter(d => similar(name,clean(d.name)));
      if (!salad && candidates.length && candidates.length<=4 && !/\b(sin|extra|menos|no)\b/.test(name)) {
        throw new Clarification(matches.length ? '¿Cuál preferís?' : '¿Quisiste decir esto?',
          candidates.map(d => {
            const category = d.code.startsWith('EMP') ? 'empanada de ' : d.code.startsWith('PIZ') ? 'pizza de ' : '';
            return {label: qty+' × '+category+d.name, input:replace(qty+' '+category+d.name)};
          }));
      }
      throw Error(matches.length > 1 ? '¿Cuál preferís? ' + matches.slice(0,3).map(d => d.name).join(' · ') + '. Precisá el plato.'
        : 'Me falta entender “' + part.replace(/cuatroquesos/g,'cuatro quesos') + '”. ¿Podés editar esa parte?');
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
