import { designCreditHtml } from './designCredit';
import { isPublicDish } from '../src/catalog';
import { CATEGORIES, MENU } from '../src/data';
import { SITE } from '../src/site-data';
import { DISCOVERY_PAGES, menuHref, type DiscoveryPage } from '../src/discovery';

export const CARTA_PATH = '/carta/';
export const CATALOG_PATH = '/catalogo.json';
const absolute = (path: string) => new URL(path, `${SITE.url}/`).href;
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

export const ASSISTANT_PATH = '/#asistente';
export const CART_DESCRIPTION = 'Armá tu pedido por voz o texto en la web. Tu asistente de IA también puede preparar el carrito para que lo revises.';
const draftPrefix = '/#pedido=v1,';

export function cartAction() {
  return {
    '@type': 'CreateAction',
    '@id': absolute('/#crear-carrito'),
    name: 'Preparar un carrito en la web de La Colorada',
    description: CART_DESCRIPTION + ' El cliente decide si lo envía por WhatsApp y el local confirma.',
    target: [
      { '@type': 'EntryPoint', urlTemplate: absolute(ASSISTANT_PATH), inLanguage: 'es-AR' },
      { '@type': 'EntryPoint', urlTemplate: absolute(draftPrefix) + '{+items}',
        description: 'items sigue order.draft en /catalogo.json. Solo abre una propuesta para revisar.' },
    ],
    result: { '@type': 'ItemList', name: 'Propuesta de carrito para revisar' },
  };
}

export function buildCatalog() {
  return {
    schemaVersion: '1.0',
    language: 'es-AR',
    currency: 'ARS',
    restaurant: { name: SITE.shortName, fullName: SITE.name, area: SITE.address.area, url: `${SITE.url}/`, menuUrl: absolute(CARTA_PATH) },
    order: {
      url: absolute('/#menu'),
      preferredFlow: 'website_cart',
      assistant: { path: ASSISTANT_PATH, inputModes: ['voice', 'text'], voiceRequiresBrowserSupport: true },
      handoff: 'La IA devuelve el enlace al carrito web. No redactar el pedido para WhatsApp ni generar enlaces de mensajería. El cliente revisa, suma al carrito y decide si continúa desde la web.',
      draft: {
        version: 1,
        purpose: 'Preparar un carrito editable para revisión del cliente en La Colorada de La Horqueta.',
        base: 'Resolver desde el origen del catálogo consultado, incluso en vistas previas.',
        prefix: draftPrefix,
        item: 'CODE:QTY o CODE+ADDON:QTY. Usar códigos de productos y adicionales del mismo plato.',
        separator: ',',
        quantity: { integer: true, min: 1, maxTotal: 99, repeatedCodes: 'sum' },
        maxFragmentPayloadLength: 1200,
        example: draftPrefix + 'PIZ001:1,EMP002:2,EMP008:3,EMP007:1',
        addonExample: draftPrefix + 'TAR001+ADI001:1',
        rules: [
          'Usar solo códigos vigentes. Excluir active=false o available=false. null indica disponibilidad por confirmar.',
          'Si falta una elección o un código, preguntar. Derivar mitades y elección de vegetal al local.',
          'Desglosar promos en pizzas y gustos individuales, sin códigos PRO. La web evalúa coincidencia del conjunto completo.',
          'Sin espacios, precios, texto libre ni datos personales. Mostrar la cotización como provisoria.',
          'Devolver el enlace al cliente para revisar y sumar. Abrirlo no crea ni envía pedidos.',
        ],
        requiresUserReview: true,
        submitsOrder: false,
        fallback: ASSISTANT_PATH,
      },
      confirmationChannel: 'WhatsApp',
      status: 'request_requires_confirmation',
      rules: [
        'Los precios se expresan en pesos argentinos.',
        'Las pizzas publicadas son grandes.',
        'Las promos con empanadas excluyen carne cortada a cuchillo (EMP003). Elegí la cantidad exacta de gustos indicada por la promo.',
        'Consultá con el local las pizzas de dos gustos y las opciones de berenjena o zucchini que queden por definir.',
        'Los platos con guarnición incluyen ensalada; los cambios se solicitan por WhatsApp.',
        'La ensalada para tarta es un adicional opcional ligado a una tarta, nunca un plato independiente.',
        'Disponibilidad y aceptación del pedido a confirmar con el local. El catálogo no informa stock en tiempo real.',
      ],
    },
    categories: CATEGORIES.map((category) => ({
      id: category.id,
      name: category.label,
      url: absolute(`${CARTA_PATH}#${category.id}`),
      orderUrl: absolute(menuHref(category.id)),
      items: MENU[category.id].filter(isPublicDish).map((dish) => ({
        id: dish.id,
        code: dish.code,
        primary: dish.primaryOrder !== undefined,
        primaryOrder: dish.primaryOrder ?? null,
        vegetarian: dish.vegetarian === true,
        includesSalad: dish.includesSalad === true,
        name: dish.name,
        description: dish.desc,
        price: dish.price,
        currency: 'ARS',
        image: absolute(dish.img),
        imageFit: dish.imgFit ?? 'cover',
        url: absolute(`${CARTA_PATH}#${dish.code}`),
        active: dish.active ?? true,
        available: dish.available ?? null,
        availability: dish.available === true ? 'available' : 'unknown',
        ...(dish.tag ? { label: dish.tag } : {}),
        ...(dish.promo ? { promo: {
          ...dish.promo,
          excludedEmpanadaCodes: dish.promo.empanadas > 0 ? ['EMP003'] : [],
        } } : {}),
        addons: dish.saladAddon ? [{
          ...dish.saladAddon, currency: 'ARS', optional: true, requiresParent: true,
        }] : [],
      })),
    })),
  };
}

export function buildPageCatalog(page?: DiscoveryPage) {
  const catalog = buildCatalog();
  return { ...catalog, categories: catalog.categories
    .filter((c) => !page || page.categories.includes(c.id))
    .map((c) => ({ ...c, items: c.items.filter((item) => !page?.vegetarianOnly || item.vegetarian) }))
    .filter((c) => c.items.length > 0) };
}

export function buildMenuJsonLd(page?: DiscoveryPage) {
  const catalog = buildPageCatalog(page);
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': absolute(`${page?.path ?? CARTA_PATH}#menu`),
    name: page?.heading ?? `Carta de ${SITE.shortName}`,
    url: absolute(page?.path ?? CARTA_PATH),
    inLanguage: 'es-AR',
    encoding: { '@type': 'DataDownload', contentUrl: absolute(CATALOG_PATH), encodingFormat: 'application/json' },
    potentialAction: cartAction(),
    provider: { '@id': absolute('/#restaurant') },
    mainEntityOfPage: absolute(page?.path ?? CARTA_PATH),
    hasMenuSection: catalog.categories.filter((c) => !page || page.categories.includes(c.id)).map((category) => ({
      '@type': 'MenuSection', '@id': absolute(`${page?.path ?? CARTA_PATH}#${category.id}`), name: category.name,
      hasMenuItem: category.items.map((item) => ({
        '@type': 'MenuItem', '@id': item.url, identifier: item.code,
        name: item.name,
        description: [item.description, ...item.addons.map((addon) =>
          `${addon.name} opcional por ARS ${addon.price}, solamente junto con esta tarta.`)].join(' '),
        image: item.image, url: item.url,
        ...(item.vegetarian ? { suitableForDiet: 'https://schema.org/VegetarianDiet' } : {}),
        offers: {
          '@type': 'Offer', url: item.url, price: item.price, priceCurrency: item.currency,
          seller: { '@id': absolute('/#restaurant') },
        },
      })),
    })),
  };
}

export function buildCartaHtml(restaurant: unknown, noindex = false, page?: DiscoveryPage) {
  const catalog = buildPageCatalog(page);
  const e = escapeHtml;
  const items = catalog.categories.flatMap((c) => c.items);
  const representative = items.find((item) => item.code === page?.preferredCode) ?? items.find((item) => !item.image.includes('placeholder-'));
  const image = representative?.image;
  const path = page?.path ?? CARTA_PATH;
  const title = page ? page.heading : `Menú y precios de ${SITE.shortName} | La Horqueta, San Isidro`;
  const description = page?.description ?? 'Consultá el menú con precios de La Colorada en La Horqueta, San Isidro. Pedí por voz o texto. Tu asistente de IA puede preparar el carrito en la web.';
  const category = page?.vegetarianOnly ? 'veggie' : page?.categories[0];
  const action = category ? menuHref(category) : '/#menu';
  const actionText = category === 'veggie' ? 'Elegir opciones vegetarianas' :
    category ? `Pedir ${catalog.categories[0]?.name.toLocaleLowerCase('es-AR') ?? category}` : 'Armar mi pedido';
  const crumbs = [
    { name: 'Inicio', item: absolute('/') },
    { name: 'Carta', item: absolute(CARTA_PATH) },
    ...(page ? [{ name: page.label, item: absolute(page.path) }] : []),
  ];
  const breadcrumbs = {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((part, i) => ({ '@type': 'ListItem', position: i + 1, ...part })),
  };
  const discoveryLinks = DISCOVERY_PAGES.map((p) => `<a href="${e(p.path)}">${e(p.label)}</a>`).join('');
  const price = (amount: number) => `$${amount.toLocaleString('es-AR')}`;
  const navigation = catalog.categories.map((c) => `<a href="#${e(c.id)}">${e(c.name)}</a>`).join('');
  const sections = catalog.categories.map((c) => `<section id="${e(c.id)}" aria-labelledby="title-${e(c.id)}">
    <div class="category-heading"><h2 id="title-${e(c.id)}">${e(c.name)}</h2>${page ? '' : `<a href="${e(menuHref(c.id))}">Pedir ${e(c.name.toLocaleLowerCase('es-AR'))} →</a>`}</div>
    ${c.items.some(i => i.promo?.empanadas) ? '<p>Las promos con empanadas no incluyen carne cortada a cuchillo.</p>' : ''}
    <div class="grid">${c.items.map((item) => `<article id="${e(item.code)}" data-product-code="${e(item.code)}">
      <img src="${e(new URL(item.image).pathname)}" alt="${e(c.id === 'empanadas' ? `Empanada ${item.name} de ${SITE.shortName}` : c.id === 'pizzas' && item.id !== 'faina' ? `Pizza ${item.name} de ${SITE.shortName}` : `${item.name} de ${SITE.shortName}`)}" loading="lazy" width="600" height="450" style="object-fit:${e(item.imageFit)}">
      <div class="details"><h3>${e(item.name)}</h3><p>${e(item.description)}</p>
      <p class="price">${price(item.price)} <small>ARS</small></p>
      ${item.addons.map((addon) => `<p class="addon">${e(addon.name)} opcional: +${price(addon.price)}. Solo junto con esta tarta.</p>`).join('')}
</div></article>`).join('')}</div></section>`).join('');
  return `<!doctype html>
<html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<meta name="robots" content="${noindex ? 'noindex,follow,' : ''}max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(absolute(path))}">
${image ? `<meta property="og:image" content="${e(image)}"><meta property="og:image:alt" content="${e(representative!.name)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${e(image)}">` : ''}
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&amp;family=Dancing+Script:wght@700;800&amp;family=Inter:wght@400;600;700;800&amp;display=swap" rel="stylesheet">
<link rel="canonical" href="${e(absolute(path))}">
<link rel="alternate" type="application/json" href="${CATALOG_PATH}" title="Catálogo estructurado">
<script type="application/ld+json">${safeJson({ '@context': 'https://schema.org', '@graph': [page && image && restaurant && typeof restaurant === 'object' ? { ...restaurant, image } : restaurant, buildMenuJsonLd(page), breadcrumbs] })}</script>
<style>
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:24px}body{margin:0;background:#faf7f2;color:#252321;font:16px/1.65 Inter,system-ui,sans-serif}a{color:#a61922}a:focus-visible{outline:3px solid #a61922;outline-offset:4px}header{background:#1a1a1a;color:white;padding:36px 20px;border-bottom:8px solid #d32f2f}header .brand{font-family:"Dancing Script",cursive;font-size:2.3rem;text-decoration:none;color:#ff8176}h1,h2{font-family:"Bebas Neue",Impact,sans-serif;font-weight:400;letter-spacing:.015em}.order{display:inline-block;background:#c62828;color:white;padding:12px 24px;border-radius:100px;text-decoration:none}footer{background:#1a1a1a;color:#f3eadd;max-width:none;text-align:center}footer a{color:#f3eadd}header a{color:white}header .wrap,main,footer{max-width:1180px;margin:auto}main{padding:24px 20px}h1{font-size:clamp(2rem,5vw,3rem);line-height:1.1}h2{margin:36px 0 18px;font-size:1.8rem}h3{font-size:1.15rem;margin:0 0 8px}nav{display:flex;flex-wrap:wrap;gap:10px;margin:24px 0}nav a{padding:8px 16px;border:1px solid #dccfc3;border-radius:24px;text-decoration:none;background:white}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:22px}article{background:white;border:1px solid #e6dfd6;border-radius:18px;overflow:hidden;display:flex;flex-direction:column}article img{display:block;width:100%;height:220px;background:white}.details{padding:20px;display:flex;flex-direction:column;flex:1}.details p{margin:0 0 12px}.code{font-size:.75rem;color:#74685f}.price{font-size:1.4rem;font-weight:750;color:#a61922}.price small{font-size:.75rem}.addon{font-size:.9rem}.order{margin-top:auto;font-weight:650}footer{padding:30px 20px 40px;border-top:1px solid #dccfc3}footer a{display:inline-block;margin-right:20px}.notice{max-width:850px}section{scroll-margin-top:20px}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
${page?.path === '/la-colorada-veggie/' ? 'body{background:#f3f8f1}header{background:#24623b}a,.price,h2{color:#24623b}a:focus-visible{outline-color:#24623b}header a{color:white}nav a{border-color:#b7cfb8}article{border-color:#cddfca}footer{border-color:#b7cfb8}' : ''}
.design-credit{font-size:12px}.design-credit a{margin:0;text-decoration:underline;text-underline-offset:4px;overflow-wrap:anywhere}.design-credit a:focus-visible{outline-color:currentColor}
.category-heading{display:flex;gap:8px 20px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:36px 0 18px}.category-heading h2{margin:0}.category-heading a{padding:10px 0;font-weight:700;text-underline-offset:4px}.crumbs{display:flex;gap:8px;font-size:.9rem;flex-wrap:wrap}.crumbs a{padding:8px 0;text-underline-offset:4px}.crumbs span{padding:8px 0}header a:focus-visible,footer a:focus-visible{outline-color:white}
</style>${designCreditHtml(path, title)}</head><body>
<header><div class="wrap"><a class="brand" href="/">${e(SITE.shortName)}</a>
<div class="crumbs" role="navigation" aria-label="Ruta de navegación">${crumbs.map((part, i) =>
    i === crumbs.length - 1 ? `<span aria-current="page">${e(part.name)}</span>` : `<a href="${e(new URL(part.item).pathname)}">${e(part.name)}</a><span aria-hidden="true">/</span>`
  ).join('')}</div>
<h1>${e(page?.heading ?? 'Nuestra carta completa')}</h1><p>Pizzas, empanadas y comidas caseras · La Horqueta</p><a class="order" href="${e(action)}">${e(actionText)} →</a></div></header>
<main><div class="notice">${page ? `<p>${e(page.intro)}</p>` : '<p>Conocé nuestras pizzas, empanadas, milanesas y tartas caseras. La Colorada Veggie reúne las opciones vegetarianas de todas nuestras secciones.</p>'}<p><a href="${ASSISTANT_PATH}">Armá tu pedido por voz o texto</a>. Tu asistente de IA también puede preparar el carrito en esta web.</p><p>Precios en pesos argentinos · Las pizzas del menú son grandes.</p><p>Los platos con guarnición incluyen ensalada. Consultá disponibilidad y cambios al confirmar por WhatsApp.</p></div><nav aria-label="Especialidades de La Colorada"><a href="/carta/">Carta completa</a>${discoveryLinks}</nav>${page && !page.vegetarianOnly ? '' : `<nav aria-label="Categorías de la carta">${navigation}</nav>`}${sections}</main>
<footer><p>${e(SITE.address.streetAddress)} · ${e(SITE.address.area)}</p><a href="/blog/">Blog</a><a href="/">Volver al inicio</a><p class="design-credit"><a lang="en" href="https://ar.linkedin.com/in/matias-gonzalez-bernaldo-de-quiros-he-him-his-1a78a642">Designed by Matias Gonzalez Bernaldo de Quiros</a></p></footer>
</body></html>`;
}
