import { isPublicDish } from '@/catalog';
import { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Minus, Leaf, Search, X, ShoppingBag, ChevronRight } from 'lucide-react';
import { CATEGORIES, MENU } from '@/data';
import type { CategoryId } from '../data';
import type { Dish } from '../types';
import { useCart, formatARS } from '../cart';
import { PromoCard } from './PromoCard';

import { OrderAssistant } from './OrderAssistant';

type SectionId = CategoryId | 'veggie';

const categoryTerms = new Map<string, SectionId>([
  ['pizza', 'pizzas'], ['empa', 'empanadas'], ['empas', 'empanadas'], ['empanada', 'empanadas'],
  ['milamesas', 'milanesas'], ['milamesa', 'milanesas'], ['mila', 'milanesas'], ['milas', 'milanesas'], ['milanesa', 'milanesas'],
  ['tarta', 'tartas'], ['ensalada', 'ensaladas'], ['pasta', 'pastas'], ['medallon', 'medallones'],
  ['promo', 'promos'], ['promocion', 'promos'], ['promociones', 'promos'], ['veggie', 'veggie'],
  ['vegetariano', 'veggie'], ['vegetariana', 'veggie'], ['vegetarianas', 'veggie'], ['vegetarianos', 'veggie'],
  ...CATEGORIES.map(c => [c.id, c.id] as [string, SectionId]),
]);

const normalizeSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-AR')
    .replace(/\b(?:muzza|muza|mozzarella|muzzarela)\b/g, 'muzzarella')
    .replace(/\b(?:jyq|j\s*&\s*q)\b/g, 'jamon y queso');

const allDishes = CATEGORIES.flatMap(c => MENU[c.id]).filter(isPublicDish);

function lookup(query: string) {
  const normalized = normalizeSearchText(query).trim();
  const [first, ...rest] = normalized.split(/\s+/);
  const category = categoryTerms.get(first);
  const terms = (category ? rest : [first, ...rest])
    .filter(term => term && !['con', 'de', 'y', 'a', 'la', 'el'].includes(term));
  const source = category === 'veggie' ? allDishes.filter(d => d.vegetarian)
    : category ? MENU[category].filter(isPublicDish) : allDishes;
  const results = source.filter(dish => {
    const content = normalizeSearchText([dish.name, dish.desc, dish.code].join(' '));
    return terms.every(term => content.includes(term));
  });
  return { category, results, categoryOnly: category && terms.length === 0 };
}

// Keep the previous layout available locally for side-by-side review.
const currentLayout = import.meta.env.DEV && new URLSearchParams(window.location.search).get('menu') === 'actual';

function categoryFromLocation(): SectionId {
  if (window.location.hash === '#promos') return 'promos';
  const requested = new URLSearchParams(window.location.search).get('categoria');
  if (requested === 'veggie') return 'veggie';
  return CATEGORIES.find((category) => category.id === requested)?.id ?? 'pizzas';
}

export function MenuSection() {
  const [selected, setCat] = useState<SectionId>(categoryFromLocation);
  const searchRef = useRef<HTMLInputElement>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const categoryAnchorRef = useRef<HTMLDivElement>(null);
  const categoryRowRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overview, setOverview] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const firstExtraRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const [salads, setSalads] = useState<Record<string, boolean>>({});
  const { add, count, total, items, setQty, isOpen, setOpen, validating } = useCart();

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => setMenuVisible(entry.isIntersecting), {
      rootMargin: '-84px 0px -72px 0px',
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sync = () => {
      if (['#promos', '#menu-categorias', '#menu', ''].includes(window.location.hash)) {
        setCat(categoryFromLocation());
        setQuery('');
        setOverview(false);
        setExpanded(false);
      }
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const { category, results, categoryOnly } = useMemo(() => lookup(query), [query]);
  const hasQuery = query.trim().length > 0;
  const searching = hasQuery && !categoryOnly;
  const cat = category ?? selected;
  const available = cat === 'veggie' ? allDishes.filter(d => d.vegetarian) : MENU[cat].filter(isPublicDish);
  const empanadas = category === 'empanadas' || (!searching && cat === 'empanadas');
  const empanadaCount = items.reduce((sum, i) => sum + (i.dish.code.startsWith('EMP') ? i.qty : 0), 0);
  const featured = (currentLayout || cat === 'veggie') ? [] : available
    .flatMap((dish) => dish.primaryOrder === undefined ? [] : [{ dish, order: dish.primaryOrder }])
    .sort((a, b) => a.order - b.order)
    .map(({ dish }) => dish);
  const remaining = available.filter((dish) => dish.primaryOrder === undefined);
  const canExpand = featured.length > 0 && remaining.length > 0;
  const browsing = overview && !hasQuery;
  const categoryName = cat === 'veggie' ? 'La Colorada Veggie' : CATEGORIES.find(c => c.id === cat)?.label;
  const categoryLabel = categoryName?.toLowerCase();
  const dishes = searching ? results : featured.length
    ? [...featured, ...(expanded ? remaining : [])] : available;

  function focusAfterRender(target: typeof gridRef | typeof firstExtraRef) {
    requestAnimationFrame(() => target.current?.focus());
  }

  function selectCategory(category: SectionId, showAll = false) {
    setCat(category);
    setExpanded(showAll);
    setOverview(false);
    setQuery('');
    const url = new URL(window.location.href);
    url.searchParams.set('categoria', category);
    url.hash = 'menu-categorias';
    if (window.location.href !== url.href) window.history.pushState(window.history.state, '', url);
    requestAnimationFrame(() => {
      categoryAnchorRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
      if (showAll) gridRef.current?.focus({ preventScroll: true });
      else if (category === 'veggie') gridRef.current?.focus({ preventScroll: true });
      else categoryRowRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }

  return (
    <section id="menu" ref={sectionRef} className="pt-10 pb-32 sm:pt-16 bg-white">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="text-center max-w-2xl mx-auto mb-5">
          <h2 className="font-display text-5xl sm:text-6xl text-ink-800 tracking-wide">
            Nuestro menú
          </h2>
          <p className="mt-2 text-sm text-ink-500">Pedí por voz o texto. Tu IA también puede armar el carrito acá.</p>
        </div>

        <OrderAssistant />
        <p id="promos" className="scroll-mt-24 mt-4 mb-4 text-center text-sm font-semibold text-crimson-700">
          Delivery gratis en zona · Consultá cobertura con el local
        </p>
        {/* Search bar */}
        <div className="max-w-xl mx-auto mb-4">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-400 pointer-events-none" />
            <input
              type="search"
              value={query}
              ref={searchRef}
              enterKeyHint="search"
              onChange={(e) => { setQuery(e.target.value); setOverview(false); setExpanded(false); }}
              onKeyDown={e => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                if (category && categoryOnly) selectCategory(category, true);
                else if (results.length) {
                  gridRef.current?.focus({ preventScroll: true });
                  gridRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
                }
              }}
              aria-label="Buscar plato o ingrediente"
              placeholder="Buscá empanadas, milas, jamón…"
              className="w-full pl-12 pr-12 py-3.5 rounded-full bg-ink-50 ring-1 ring-ink-200 focus:ring-2 focus:ring-crimson-400 focus:bg-white outline-none text-ink-800 placeholder:text-ink-400 transition-all"
            />
            {hasQuery && (
              <button
                onClick={() => { setQuery(''); searchRef.current?.focus(); }}
                className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-ink-500 hover:text-crimson-500 transition-colors"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div id="menu-categorias" ref={categoryAnchorRef} className="scroll-mt-[84px]" />
        <nav aria-label="Categorías de comida" className="sticky top-[84px] z-40 -mx-5 sm:-mx-8 px-3 sm:px-8 py-2 mb-4 bg-white border-b border-ink-100 shadow-sm">
          <div ref={categoryRowRef} className="menu-category-grid">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => selectCategory(c.id)}
                aria-pressed={(!searching || !!category) && !browsing && cat === c.id}
                className={`menu-category-button rounded-xl font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-600 ${(!searching || !!category) && !browsing && cat === c.id ? 'bg-crimson-700 text-white' : 'bg-ink-50 text-ink-800 hover:bg-crimson-50'}`}
              >
                <c.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        </nav>

        {!searching && !browsing && (
          <div className="mb-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="font-display text-3xl text-ink-800" aria-live="polite">
                {categoryName} <span className="ml-1 text-base font-body text-ink-500">({available.length})</span>
              </h3>
              {empanadas && <p className="text-sm text-crimson-700 font-semibold" role="status">
                {empanadaCount ? `${empanadaCount} en tu pedido` : 'Elegí cuántas de cada gusto'}
              </p>}
              {cat === 'pizzas' && <p className="text-sm text-ink-500">Todas las pizzas son grandes.</p>}
            </div>
            {available.some(item => item.includesSalad) && <p className="text-sm text-ink-500">
              Los platos con guarnición incluyen ensalada. Consultá cambios por WhatsApp.
            </p>}
          </div>
        )}

        {!currentLayout && !searching && (
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <button type="button" aria-pressed={!browsing && cat === 'veggie'}
              onClick={() => selectCategory(cat === 'veggie' && !browsing ? 'pizzas' : 'veggie')}
              className="flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-semibold text-green-800 bg-green-50 hover:bg-green-100 aria-pressed:ring-2 ring-green-700">
              <Leaf className="h-4 w-4" aria-hidden="true" /> Veggie
            </button>
            <button
              type="button"
              aria-pressed={browsing}
              onClick={() => { setQuery(''); setOverview(!overview); requestAnimationFrame(() => categoryAnchorRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' })); }}
              className="px-3 py-2.5 rounded-full font-bold text-sm text-crimson-700 ring-1 ring-crimson-200 hover:bg-crimson-50"
            >
              {browsing ? 'Volver al menú' : 'Ojear toda la carta'}
            </button>
          </div>
        )}

        {browsing && (
          <div className="grid md:grid-cols-2 items-start gap-6">
            {CATEGORIES.map(({ id, label }) => {
              const items = MENU[id].filter(isPublicDish);
              if (!items.length) return null;
              return (
                <section key={id} className="rounded-2xl ring-1 ring-ink-200 p-5">
                  <h3 className="font-bold text-lg text-ink-800">{label}</h3>
                  <ul className="mt-2 divide-y divide-ink-100">
                    {items.map((dish) => (
                      <li key={dish.id} className="flex justify-between gap-3 py-2 text-sm">
                        <span>{dish.name}</span>
                        <span className="shrink-0 font-semibold">{formatARS(dish.price)}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => selectCategory(id, true)}
                    className="mt-3 font-bold text-crimson-700 underline"
                  >
                    Ver platos de {label.toLowerCase()}
                  </button>
                </section>
              );
            })}
          </div>
        )}

        {/* Search results count */}
        {searching && (
          <p role="status" className="text-center text-ink-500 mb-8">
            {results.length > 0
              ? `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'} para "${query}"`
              : `No encontramos nada para "${query}"`}
          </p>
        )}

        {!browsing && !searching && dishes.length === 0 && (
          <p className="text-center text-ink-500 mb-8">Por ahora no hay platos disponibles en esta categoría.</p>
        )}

        {!browsing && <>
        <div
          ref={gridRef}
          tabIndex={-1}
          aria-label={searching ? 'Resultados de búsqueda' : categoryLabel}
          key={searching ? 'search' : cat}
          className={`grid sm:grid-cols-2 lg:grid-cols-3 scroll-mt-[208px] lg:scroll-mt-[156px] ${empanadas ? 'gap-3' : 'gap-6'}`}
        >
          {dishes.map((dish, index) => dish.promo ? <PromoCard key={dish.id} dish={dish} /> : dish.code.startsWith('EMP') ? (
            <EmpanadaRow key={dish.id} dish={dish} showCategory={!empanadas} qty={items.find(i => i.dish.id === dish.id)?.qty ?? 0}
              disabled={validating} onPlus={() => add(dish, false, false)} onMinus={qty => setQty(dish.id, qty)} />
          ) : (
            <article
              key={dish.id}
              ref={!searching && canExpand && index === featured.length ? firstExtraRef : undefined}
              tabIndex={!searching && canExpand && index === featured.length ? -1 : undefined}
              className="scroll-mt-[208px] lg:scroll-mt-[156px] group flex flex-col rounded-2xl overflow-hidden bg-white ring-1 ring-ink-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
            >
              <div className="relative h-48 overflow-hidden">
                <img
                  src={dish.img}
                  alt={dish.name}
                  loading="lazy"
                  className={`w-full h-full ${dish.imgFit === 'contain' ? 'object-contain' : 'object-cover'} group-hover:scale-105 transition-transform duration-500`}
                />
                <div className="absolute top-3 left-3 right-3 flex flex-wrap gap-2">
                  {dish.tag && dish.tag !== 'Veggie' && <span className="px-3 py-1 rounded-full text-white text-[10px] font-bold uppercase tracking-wider shadow-md bg-crimson-500">{dish.tag}</span>}
                  {dish.vegetarian && <span className="px-3 py-1 rounded-full text-white text-[10px] font-bold uppercase tracking-wider shadow-md bg-green-700">Veggie</span>}
                </div>
              </div>
              <div className="flex flex-col flex-1 p-5">
                <h3 className="font-bold text-lg text-ink-800">{dish.name}</h3>
                <p className="mt-1.5 text-sm text-ink-500 leading-relaxed flex-1">
                  {dish.desc}
                </p>
                {dish.saladAddon && (
                  <label className="mt-3 flex items-center gap-2 text-sm text-ink-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(salads[dish.id])}
                      onChange={(event) => setSalads((prev) => ({ ...prev, [dish.id]: event.target.checked }))}
                      className="w-4 h-4 accent-crimson-500"
                    />
                    Sumar ensalada +{formatARS(dish.saladAddon.price)}
                  </label>
                )}
                <div className="mt-4 flex items-center justify-between">
                  <span className="font-display text-2xl text-crimson-500">
                    {formatARS(dish.price + (salads[dish.id] ? dish.saladAddon?.price ?? 0 : 0))}
                  </span>
                  <button
                    aria-label={`Agregar ${dish.name}`}
                    onClick={() => {
                      add(dish, Boolean(salads[dish.id]));
                      setSalads((prev) => ({ ...prev, [dish.id]: false }));
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-ink-800 text-white text-sm font-bold hover:bg-crimson-500 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Agregar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
        {!searching && canExpand && (
          <div className="mt-8 text-center">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => {
                setExpanded(!expanded);
                focusAfterRender(expanded ? gridRef : firstExtraRef);
              }}
              className="px-6 py-3 rounded-full font-bold bg-crimson-500 text-white hover:bg-crimson-600"
            >
              {expanded ? 'Ver menos' : `Ver todas las ${categoryLabel}`}
            </button>
          </div>
        )}
        </>}
        <span className="sr-only" role="status">{count ? `Tu pedido, ${count} unidades, ${formatARS(total)}` : 'Pedido vacío'}</span>
        {menuVisible && count > 0 && !isOpen && (
          <div className="fixed inset-x-0 bottom-0 z-40 px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] pointer-events-none">
            <button type="button" onClick={() => setOpen(true)} className="pointer-events-auto mx-auto flex w-full max-w-lg min-h-14 items-center gap-3 rounded-2xl bg-crimson-700 text-white px-4 py-3 font-bold shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-600">
              <ShoppingBag className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-left">Ver mi pedido <span className="text-sm font-medium">({count})</span></span>
              <span>{formatARS(total)}</span><ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function EmpanadaRow({ dish, qty, disabled, onPlus, onMinus, showCategory }: {
  dish: Dish; qty: number; disabled: boolean; onPlus: () => void; onMinus: (value: number) => void; showCategory: boolean;
}) {
  return (
    <article className={`flex flex-col justify-between gap-2 rounded-2xl ring-1 p-3 sm:p-4 transition-colors ${qty ? 'bg-cream-50 ring-crimson-200' : 'bg-white ring-ink-100'}`}>
      <div className="flex items-start gap-3">
        <img src={dish.img} alt="" loading="lazy" className={`size-16 sm:size-20 shrink-0 rounded-xl ${dish.imgFit === 'contain' ? 'object-contain' : 'object-cover'}`} />
        <div>
          <h3 className="text-base font-bold text-ink-800 leading-snug">
            {showCategory && <span className="block text-xs text-ink-500 font-medium">Empanada</span>}
            {dish.name}
            {dish.vegetarian && <span className="ml-2 text-xs text-green-800 font-semibold">Veggie</span>}
          </h3>
          <p className="mt-1 text-sm text-ink-500 leading-snug">{dish.desc}</p>
        </div>
      </div>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-lg text-ink-800 font-bold tabular-nums">{formatARS(dish.price)} <span className="text-xs text-ink-500 font-normal">c/u</span></span>
        <div className="flex items-center rounded-full ring-1 ring-ink-100 bg-white" role="group" aria-label={dish.name}>
          <button type="button" disabled={disabled || !qty} onClick={() => onMinus(qty - 1)} aria-label={`Restar una de ${dish.name}`}
            className="size-11 grid place-items-center rounded-full text-crimson-700 hover:bg-crimson-50 disabled:text-ink-200">
            <Minus aria-hidden="true" size={18} />
          </button>
          <span className="min-w-8 text-center tabular-nums font-bold">{qty}</span>
          <button type="button" disabled={disabled} onClick={onPlus} aria-label={`Sumar una de ${dish.name}`}
            className="size-11 grid place-items-center rounded-full bg-crimson-600 hover:bg-crimson-700 text-white">
            <Plus aria-hidden="true" size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}
