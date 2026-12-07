import { useState } from 'react';
import { Gift, Plus, Minus } from 'lucide-react';
import type { Dish } from '../types';
import { MENU } from '../data';
import { isPublicDish } from '../catalog';
import { preparePromoDish } from '../cart-items';
import { useCart, formatARS } from '../cart';
import { trackPromo } from '../analytics';

const catalog = Object.values(MENU).flat();
export function PromoCard({ dish }: { dish: Dish }) {
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState(false);
  const { add } = useCart();
  const promo = dish.promo!;
  const options = MENU.empanadas.filter(p => isPublicDish(p) && p.code !== 'EMP003');
  const remaining = promo.empanadas - Object.values(choices).reduce((sum, n) => sum + n, 0);
  const prepared = preparePromoDish(dish, choices, catalog);
  function change(code: string, delta: number) {
    setChoices(prev => {
      const used = Object.values(prev).reduce((sum, n) => sum + n, 0);
      const qty = (prev[code] ?? 0) + delta;
      if (qty < 0 || used + delta > promo.empanadas) return prev;
      return { ...prev, [code]: qty };
    });
  }
  return <article className="flex flex-col rounded-2xl overflow-hidden bg-white ring-1 ring-ink-100 shadow-sm">
    <div className="relative h-48 overflow-hidden flex">
      {promo.pizzas.map(code => catalog.find(p => p.code === code)).filter((p): p is Dish => Boolean(p)).map(p => <img key={p.code} src={p.img} alt={p.name} className="min-w-0 flex-1 object-cover" loading="lazy" />)}
      {promo.empanadas > 0 && <img src={MENU.empanadas[0].img} alt="Empanadas" className="min-w-0 flex-1 object-cover" loading="lazy" />}
      <span className="absolute top-3 left-3 rounded-full bg-yellow-300 text-ink-800 font-bold px-3 py-1 text-sm flex gap-1 items-center"><Gift className="w-4 h-4" /> PROMO</span>
    </div>
    <div className="p-5 flex flex-col flex-1">
      <h3 className="font-bold text-lg text-ink-800">{dish.name}</h3>
      <p className="text-sm text-ink-500 mt-1">{dish.desc}</p>
      <p className="text-sm font-semibold mt-2">{promo.people}</p>
      <div className="flex flex-wrap items-center gap-2 mt-3"><del className="text-ink-500">{formatARS(promo.regularPrice)}</del><span className="font-display text-3xl text-crimson-500">{formatARS(dish.price)}</span><span className="text-sm font-bold text-green-700">Ahorrás {formatARS(promo.regularPrice - dish.price)}</span></div>
      {promo.empanadas > 0 && !editing && <button type="button" className="mt-4 rounded-full bg-crimson-500 text-white font-bold px-4 py-3" onClick={() => setEditing(true)}>Elegir {promo.empanadas} empanadas</button>}
      {editing && <div className="mt-4">
        <p aria-live="polite" className="font-bold text-crimson-700 mb-2">Te faltan elegir {remaining} de {promo.empanadas}</p>
        <p className="text-xs text-ink-500 mb-2">No incluye carne cortada a cuchillo.</p>
        {options.map(p => <div key={p.code} className="flex items-center gap-2 border-b border-ink-100 py-1">
          <span className="text-sm flex-1">{p.name}</span>
          <button type="button" aria-label={'Restar ' + p.name} disabled={!choices[p.code]} onClick={() => change(p.code, -1)} className="w-10 h-10 rounded-full ring-1 ring-ink-200 flex items-center justify-center disabled:opacity-30"><Minus className="w-4 h-4" /></button>
          <span className="w-5 text-center font-bold">{choices[p.code] ?? 0}</span>
          <button type="button" aria-label={'Sumar ' + p.name} disabled={remaining === 0} onClick={() => change(p.code, 1)} className="w-10 h-10 rounded-full ring-1 ring-ink-200 flex items-center justify-center disabled:opacity-30"><Plus className="w-4 h-4" /></button>
        </div>)}
      </div>}
      {(editing || promo.empanadas === 0) && <button type="button" disabled={!prepared} className="mt-4 rounded-full bg-ink-800 text-white px-4 py-3 font-bold disabled:opacity-40" onClick={() => { if (prepared) { add(prepared); trackPromo(dish.code); } }}>Agregar promo</button>}
      {remaining === 0 && !prepared && <p role="alert" className="text-sm mt-2">Esta promo requiere revisión de precio o disponibilidad. Consultá al local.</p>}
    </div>
  </article>;
}
