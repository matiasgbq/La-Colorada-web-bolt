import { isPublicDish } from '@/catalog';
import { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Search, X, LayoutGrid, ShoppingBag, ChevronRight } from 'lucide-react';
import { CATEGORIES, MENU } from '@/data';
import type { CategoryId } from '../data';
import type { Dish } from '../types';
import { useCart, formatARS } from '../cart';
import { PromoCard } from './PromoCard';

type SearchResult = Dish & { category: string };

const normalizeSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-AR');

// Keep the previous layout available locally for side-by-side review.
const currentLayout = import.meta.env.DEV && new URLSearchParams(window.location.search).get('menu') === 'actual';

function categoryFromLocation(): CategoryId {
  const requested = new URLSearchParams(window.location.search).get('categoria');
  return CATEGORIES.find((category) => category.id === requested)?.id
    ?? (window.location.hash === '#promos' ? 'promos' : 'pizzas');
}

export function MenuSection() {
  const [cat, setCat] = useState<CategoryId>(categoryFromLocation);
  const [allCategories, setAllCategories] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const categoryAnchorRef = useRef<HTMLDivElement>(null);
  const categoryRowRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overview, setOverview] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const firstExtraRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const [salads, setSalads] = useState<Record<string, boolean>>({});
  const { add, count, total, isOpen, setOpen } = useCart();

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
    const row = categoryRowRef.current;
    const selected = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!row || !selected) return;
    const bounds = row.getBoundingClientRect();
    const item = selected.getBoundingClientRect();
    if (item.left < bounds.left) row.scrollLeft -= bounds.left - item.left + 8;
    else if (item.right > bounds.right) row.scrollLeft += item.right - bounds.right + 8;
  }, [cat, allCategories, overview, query]);

  useEffect(() => {
    const sync = () => {
      if (window.location.hash === '#promos' || window.location.hash === '#menu-categorias') {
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

  const searching = query.trim().length > 0;

  const results = useMemo<SearchResult[]>(() => {
    const q = normalizeSearchText(query.trim());
    if (!q) return [];
    const all: SearchResult[] = [];
    for (const c of CATEGORIES) {
      for (const dish of MENU[c.id].filter(isPublicDish)) {
        if (
          normalizeSearchText(dish.name).includes(q) ||
          normalizeSearchText(dish.desc).includes(q)
        ) {
          all.push({ ...dish, category: c.label });
        }
      }
    }
    return all;
  }, [query]);

  const available = MENU[cat].filter(isPublicDish);
  const featured = currentLayout ? [] : available
    .flatMap((dish) => dish.primaryOrder === undefined ? [] : [{ dish, order: dish.primaryOrder }])
    .sort((a, b) => a.order - b.order)
    .map(({ dish }) => dish);
  const remaining = available.filter((dish) => dish.primaryOrder === undefined);
  const canExpand = featured.length > 0 && remaining.length > 0;
  const browsing = overview && !searching;
  const categoryLabel = CATEGORIES.find((category) => category.id === cat)?.label.toLowerCase();
  const dishes = searching ? results : featured.length
    ? [...featured, ...(expanded ? remaining : [])] : available;

  function focusAfterRender(target: typeof gridRef | typeof firstExtraRef) {
    requestAnimationFrame(() => target.current?.focus());
  }

  function selectCategory(category: CategoryId, showAll = false) {
    setCat(category);
    setExpanded(showAll);
    setOverview(false);
    setQuery('');
    setAllCategories(false);
    const url = new URL(window.location.href);
    url.searchParams.set('categoria', category);
    url.hash = 'menu-categorias';
    window.history.replaceState(window.history.state, '', url);
    requestAnimationFrame(() => {
      categoryAnchorRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
      if (showAll) gridRef.current?.focus({ preventScroll: true });
      else categoryRowRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }

  return (
    <section id="menu" ref={sectionRef} className="pt-20 pb-32 sm:pt-28 sm:pb-32 bg-white">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-crimson-500 font-bold uppercase tracking-widest text-sm">
            Hacé tu pedido
          </span>
          <h2 className="mt-3 font-display text-5xl sm:text-6xl text-ink-800 tracking-wide">
            Nuestro Menú
          </h2>
          <p className="mt-4 text-ink-500">
            Armá tu pedido y confirmalo por WhatsApp en segundos. Precios en pesos.
            Las pizzas son grandes. Los platos con guarnición incluyen ensalada;
            podés pedir cambios por WhatsApp.
          </p>
        </div>

        <p id="promos" className="scroll-mt-24 mb-5 text-center font-bold text-crimson-700">Delivery gratis en zona · Consultá cobertura con el local</p>
        {/* Search bar */}
        <div className="max-w-xl mx-auto mb-8">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-400 pointer-events-none" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar plato o ingrediente"
              placeholder="Buscar plato o ingrediente..."
              className="w-full pl-12 pr-12 py-3.5 rounded-full bg-ink-50 ring-1 ring-ink-200 focus:ring-2 focus:ring-crimson-400 focus:bg-white outline-none text-ink-800 placeholder:text-ink-400 transition-all"
            />
            {searching && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-400 hover:text-crimson-500 transition-colors"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div id="menu-categorias" ref={categoryAnchorRef} className="scroll-mt-[84px]" />
        <nav aria-label="Categorías de comida" className="sticky top-[84px] z-40 -mx-5 sm:-mx-8 px-3 sm:px-8 pt-2 pb-2 mb-6 bg-white border-b border-ink-100 shadow-sm">
          <div className="flex items-center gap-2">
            <div ref={categoryRowRef} className="min-w-0 flex-1 flex items-center gap-2 overflow-x-auto overscroll-x-contain py-1" aria-label="Deslizá para ver más categorías">
              {CATEGORIES.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => selectCategory(c.id)}
                  aria-pressed={!searching && !browsing && cat === c.id}
                  className={`shrink-0 min-h-11 flex items-center gap-1.5 px-3 py-2 rounded-full font-bold text-sm whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-600 ${!searching && !browsing && cat === c.id ? 'bg-crimson-600 text-white' : 'bg-ink-50 text-ink-800 hover:bg-crimson-50'}`}
                >
                  <c.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {c.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setAllCategories(!allCategories)} aria-expanded={allCategories} aria-controls="all-menu-categories" className="shrink-0 flex items-center gap-1 min-h-11 px-2 rounded-xl text-sm font-bold text-crimson-700 border border-crimson-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-600">
              <LayoutGrid className="w-4 h-4" aria-hidden="true" /> Todas
            </button>
            <button type="button" onClick={() => { setAllCategories(false); searchRef.current?.focus({ preventScroll: true }); searchRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' }); }} aria-label="Buscar en el menú" className="shrink-0 w-11 h-11 flex items-center justify-center rounded-xl bg-ink-50 text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-600">
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <div id="all-menu-categories" hidden={!allCategories} className="max-h-[40vh] overflow-y-auto pt-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORIES.map((c) => (
                <button type="button" key={c.id} onClick={() => selectCategory(c.id)} aria-pressed={!searching && !browsing && cat === c.id} className={`min-h-12 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-600 ${!searching && !browsing && cat === c.id ? 'bg-crimson-600 text-white' : 'bg-ink-50 text-ink-800'}`}>
                  <c.icon className="w-5 h-5 shrink-0" aria-hidden="true" />{c.label}
                </button>
              ))}
            </div>
          </div>
        </nav>

        {!searching && !browsing && (
          <div className="flex items-center justify-between gap-3 mb-5">
            <h3 className="font-display text-3xl text-ink-800" aria-live="polite">{CATEGORIES.find((c) => c.id === cat)?.label}</h3>
            <span className="text-sm text-ink-500">{available.length} opciones</span>
          </div>
        )}

        {!currentLayout && !searching && (
          <div className="text-center mb-8">
            <button
              type="button"
              aria-pressed={browsing}
              onClick={() => setOverview(!overview)}
              className="px-5 py-2.5 rounded-full font-bold text-sm text-crimson-700 ring-1 ring-crimson-300 hover:bg-crimson-50"
            >
              {browsing ? 'Volver a las categorías' : 'Ojear toda la carta'}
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
          className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 scroll-mt-44"
        >
          {dishes.map((dish, index) => dish.promo ? <PromoCard key={dish.id} dish={dish} /> : (
            <article
              key={dish.id}
              ref={!searching && canExpand && index === featured.length ? firstExtraRef : undefined}
              tabIndex={!searching && canExpand && index === featured.length ? -1 : undefined}
              className="scroll-mt-44 group flex flex-col rounded-2xl overflow-hidden bg-white ring-1 ring-ink-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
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
