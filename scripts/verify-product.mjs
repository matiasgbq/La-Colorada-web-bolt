import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const distDirectory = process.env.DIST_DIR ?? 'dist';
const siteMode = process.env.SITE_MODE === 'landing' ? 'landing' : 'full';
const siteUrl = 'https://lacoloradacocina.com.ar';

function readRequiredFile(fileName) {
  const filePath = join(distDirectory, fileName);
  try {
    return readFileSync(filePath, 'utf8');
  } catch {
    throw new Error(`No se encontró ${filePath}.`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const html = readRequiredFile('index.html');
const llms = readRequiredFile('llms.txt');
const robots = readRequiredFile('robots.txt');
const sitemap = readRequiredFile('sitemap.xml');
const textArtifacts = [html, llms, robots, sitemap];

['vercel.app', 'bolt.new'].forEach((origin) => {
  assert(textArtifacts.every((text) => !text.includes(origin)), `Origen temporal encontrado: ${origin}`);
});

assert(html.includes(`<link rel="canonical" href="${siteUrl}/">`), 'Canonical incorrecto.');
assert(html.includes(`<meta property="og:url" content="${siteUrl}/">`), 'og:url incorrecto.');
assert(robots === `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`, 'robots.txt incorrecto.');
assert(sitemap.includes(`<loc>${siteUrl}/</loc>`), 'sitemap.xml sin URL canónica.');
for (const entry of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
  if (entry[1].includes('<lastmod>')) {
    const expected = entry[1].includes('/blog/pedir-pizzas-empanadas-comida-san-isidro/') ? '2026-12-01' : '2026-12-09';
    assert(entry[1].includes('/blog/') && entry[1].includes('<lastmod>'+expected+'</lastmod>'), 'lastmod debe ser editorial, no fecha de build.');
  }
}

['# La Colorada', `${siteUrl}/`, 'Blanco Encalada 2229', '10:30 a 15:00', '4897-5432', '[Ubicación](/#ubicacion)', 'Pedidos Programados', 'opciones para vegetarianos o veganos', 'todo el Partido de San Isidro', 'Eventos: contactar directamente por WhatsApp', 'ChIJVxbwP8i6vJURnJyqT_sTvZE'].forEach((text) => {
  assert(llms.includes(text), `llms.txt no contiene: ${text}`);
});
assert(html.includes('opciones para vegetarianos o veganos'), 'La metadata no contiene el copy aprobado.');

if (siteMode === 'full') {
  assert(llms.includes('[Menú](/#menu)'), 'El modo full no enlaza el menú.');
} else {
  assert(!llms.includes('[Menú](/#menu)'), 'El modo landing enlaza un menú oculto.');
  assert(llms.includes('menú interactivo todavía no está publicado'), 'Landing mal descrita.');
}
assert(!llms.includes('$'), 'llms.txt no debe publicar precios.');

const sectionMeta = html.match(/<meta name="la-colorada:sections" content="([^"]*)">/);
assert(sectionMeta, 'Falta el mapa de secciones.');
const sectionIds = new Set(sectionMeta[1].split(/\s+/).filter(Boolean));
for (const match of llms.matchAll(/\]\(\/#([^)]+)\)/g)) {
  assert(sectionIds.has(match[1]), `Sección inexistente en llms.txt: ${match[1]}`);
}

const jsonLdMatch = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
assert(jsonLdMatch, 'Falta JSON-LD.');
const restaurant = JSON.parse(jsonLdMatch[1]);
assert(restaurant['@type'] === 'Restaurant', 'JSON-LD no describe un Restaurant.');
assert(restaurant.url === `${siteUrl}/`, 'JSON-LD usa otra URL.');
assert(restaurant.hasMap.includes('ChIJVxbwP8i6vJURnJyqT_sTvZE'), 'JSON-LD no enlaza Maps.');
assert(Array.isArray(restaurant.telephone) && restaurant.telephone.length === 2, 'JSON-LD perdió teléfonos.');
assert(siteMode === 'full' ? restaurant.menu === `${siteUrl}/carta/` : !('menu' in restaurant), 'Menú incorrecto en JSON-LD.');

const localReferences = [...html.matchAll(/(?:href|src)="(\/(?!\/)[^"#?]+)"/g)]
  .map((match) => decodeURIComponent(match[1]).replace(/^\//, ''))
  .filter((path) => path && !path.endsWith('.txt'));
for (const path of localReferences) {
  assert(existsSync(join(distDirectory, path)), `Asset inexistente: /${path}`);
}

console.log(`✅ Producto coherente en modo ${siteMode}: SEO, datos, secciones y assets.`);

if (siteMode === 'full') {
  const carta = readRequiredFile('carta/index.html');
  const catalog = JSON.parse(readRequiredFile('catalogo.json'));
  const items = catalog.categories.flatMap((category) => category.items);
  assert(items.length > 0 && new Set(items.map((item) => item.code)).size === items.length, 'Catálogo vacío o códigos duplicados.');
  assert(!carta.includes('<script type="module"'), 'La carta debe ser legible sin JavaScript.');
  assert(carta.includes(`rel="canonical" href="${siteUrl}/carta/"`), 'Canonical de carta incorrecto.');
  assert(sitemap.includes(`<loc>${siteUrl}/carta/</loc>`), 'Falta carta en sitemap.');
  assert(!sitemap.includes('#'), 'No incluir fragmentos en sitemap.');
  assert(llms.includes('/catalogo.json') && llms.includes('/carta/'), 'Faltan enlaces para descubrimiento.');
  const graph = JSON.parse(carta.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const menu = graph.find((entry) => entry['@type'] === 'Menu');
  assert(!existsSync(join(distDirectory, 'pedido-ia/index.html')), 'Instructivo público inesperado.');
  assert(![html, carta, sitemap, llms].some(s => s.includes('/pedido-ia/')), 'Enlace obsoleto al instructivo.');
  assert(menu.encoding.contentUrl === siteUrl + '/catalogo.json' && restaurant.subjectOf.distribution.contentUrl === menu.encoding.contentUrl, 'Catálogo no descubrible en Schema.');
  assert(llms.includes('order.draft') && catalog.order.draft.submitsOrder === false && catalog.restaurant.area.includes('La Horqueta'), 'Falta contrato de carrito o ubicación.');
  const order = catalog.order;
  assert(order.preferredFlow === 'website_cart' && order.assistant.inputModes.join() === 'voice,text', 'Falta prioridad del carrito por voz o texto.');
  assert(order.draft.requiresUserReview && order.confirmationChannel === 'WhatsApp', 'Falta revisión o confirmación.');
  for (const node of [restaurant, menu]) {
    const action = node.potentialAction;
    assert(action['@type'] === 'CreateAction' && action.description.includes('voz o texto'), 'Falta preparación del carrito.');
    const [assistant, template] = action.target;
    assert(assistant.urlTemplate === siteUrl + order.assistant.path, 'Destino del asistente incorrecto.');
    const constructed = template.urlTemplate.replace('{+items}', order.draft.example.slice(order.draft.prefix.length));
    assert(constructed === siteUrl + order.draft.example && llms.includes(constructed), 'El enlace de IA no coincide con el ejemplo.');
  }
  assert(!llms.includes('wa.me/') && !JSON.stringify(order).includes('wa.me/'), 'Enlace de mensajería directa en el flujo de IA.');
  assert(carta.includes('href="/#asistente"') && restaurant.description.includes('carrito'), 'Faltan señales del carrito web.');
  const structured = menu.hasMenuSection.flatMap((category) => category.hasMenuItem);
  assert(structured.length === items.length, 'Schema y JSON difieren.');
  for (const item of items) {
    assert(carta.includes(`data-product-code="${item.code}"`), `Plato ausente en HTML: ${item.code}`);
    assert(carta.includes(`id="${item.code}"`), `Ancla ausente: ${item.code}`);
    assert(existsSync(join(distDirectory, new URL(item.image).pathname)), `Foto ausente: ${item.code}`);
    const schema = structured.find((entry) => entry.identifier === item.code);
    assert(schema.name === item.name && schema.offers.price === item.price, `Deriva en Schema: ${item.code}`);
    assert(!('availability' in schema.offers), 'No inventar stock.');
  }
  assert(!carta.includes('InStock'), 'No inventar stock en la carta.');
} else {
  assert(!existsSync(join(distDirectory, 'carta/index.html')), 'Landing expone carta oculta.');
  assert(!restaurant.potentialAction && !llms.includes('#pedido=v1,'), 'Landing anuncia un carrito oculto.');
  assert(!existsSync(join(distDirectory, 'catalogo.json')), 'Landing expone catálogo oculto.');
  assert(!sitemap.includes('/carta/') && !llms.includes('/catalogo.json'), 'Landing enlaza catálogo oculto.');
}
console.log(`✅ Carta y catálogo: modo ${siteMode} validado.`);

const preview = process.env.VERCEL === '1' ||
  (process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH !== 'main');
const isNoindex = (text) => /<meta name="robots" content="[^\"]*\bnoindex\b/.test(text);
assert(isNoindex(html) === preview, 'Política de indexación de preview incorrecta.');
if (siteMode === 'full') {
  const carta = readRequiredFile('carta/index.html');
  assert(isNoindex(carta) === preview, 'Carta: política de preview incorrecta.');
}
if (preview) assert(readRequiredFile('_headers').includes('X-Robots-Tag: noindex'), 'Preview sin encabezados noindex.');

for (const path of ['pizzas', 'empanadas', 'milanesas', 'tartas', 'ensaladas', 'pastas', 'medallones', 'la-colorada-veggie']) {
  const file = `${path}/index.html`;
  if (siteMode !== 'full') {
    assert(!existsSync(join(distDirectory, file)), `Landing expone ${path}.`);
    assert(!sitemap.includes(`/${path}/`), `Landing enlaza ${path}.`);
    continue;
  }
  const page = readRequiredFile(file);
  assert(page.includes(`rel="canonical" href="${siteUrl}/${path}/"`), `${path}: canonical incorrecto.`);
  assert(isNoindex(page) === preview, `${path}: política de preview incorrecta.`);
  assert(page.includes('max-image-preview:large'), `${path}: falta permiso de preview grande.`);
  assert(sitemap.includes(`<loc>${siteUrl}/${path}/</loc>`), `${path}: falta en sitemap.`);
  assert(page.includes('data-product-code=') && !page.includes('<script type="module"'), `${path}: contenido no renderizado.`);
  assert(!page.includes('images.pexels.com'), `${path}: imagen genérica externa.`);
}

// Blog: static, crawlable, real images, production/preview indexing and order destination.
for (const path of ['blog', 'blog/pedir-pizzas-empanadas-comida-san-isidro', 'blog/soluciones-gastronomicas-eventos-san-isidro']) {
  const file = path + '/index.html';
  if (siteMode !== 'full') {
    assert(!existsSync(join(distDirectory, file)), 'Landing expone blog.');
    assert(!sitemap.includes('/blog/'), 'Landing enlaza blog.');
    continue;
  }
  const page = readRequiredFile(file);
  assert(page.includes('rel="canonical" href="' + siteUrl + '/' + path + '/"'), 'Canonical blog incorrecto.');
  assert(isNoindex(page) === preview, 'Blog: política de indexación incorrecta.');
  assert(sitemap.includes('<loc>' + siteUrl + '/' + path + '/</loc>'), 'Blog sin sitemap.');
  assert(/<h1[ >]/.test(page) && page.includes('<main>') && page.includes('href="/blog/"'), 'El contenido y sus enlaces deben estar en el HTML del blog.');
  assert(page.includes('#menu'), 'Blog no dirige al pedido.');
  assert(!/href="[^"]*\/carta\//.test(page), 'Blog enlaza carta en lugar de home.');
  assert(page.includes('id="especialidades"'), 'Falta bloque compartido de especialidades.');
  for (const name of ['Pizzas de molde','Empanadas','Comidas caseras','Milanesas','Ensaladas','Selección veggie','Oficinas y eventos']) assert(page.includes(name), 'Falta especialidad '+name);
  assert(page.includes('Propuesta de menú para oficinas y eventos'), 'Falta descripción editorial de portada.');
  const blogGraph = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  assert(blogGraph.some(n=>n['@type']==='BreadcrumbList'), 'Faltan breadcrumbs.');
  const article = blogGraph.find(n=>n['@type']==='BlogPosting');
  if (article) assert(article.dateModified === (path.endsWith('eventos-san-isidro') ? '2026-12-09' : '2026-12-01') && article.datePublished === '2026-12-01', 'Fechas editoriales incorrectas.');
  assert(sitemap.split('<loc>'+siteUrl+'/'+path+'/</loc>').length === 2, 'URL de blog duplicada.');

  for (const match of page.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    if (/^https:\/\//.test(match[1])) {
      assert(preview && (match[1] === 'https://cace.org.ar/cdn/shop/files/img_4635410000095937016.jpg?v=1777493826&amp;width=600' || match[1] === 'https://cace.org.ar/cdn/shop/files/img_4635410000095937016.jpg?v=1777493826&width=600' || match[1] === 'https://uar.com.ar/wp-content/uploads/MarcaUAR-horizontal.svg' || match[1].startsWith('https://cdn.pfizer.com/pfizercom/2022-10/Pfizer_Logo_Color_CMYK.png?')), 'Logo externo no autorizado fuera de preview.');
    } else {
      assert(existsSync(join(distDirectory, match[1].replace(/^\//, ''))), 'Imagen blog inexistente: ' + match[1]);
    }
  }
  if (path !== 'blog') {
    assert(page.includes('"BlogPosting"'), 'Falta datos estructurados del artículo.');
    assert(/precios (claros y )?actualizados/i.test(page), 'Falta mensaje de precios vigentes.');
    assert(/envíos sin cargo/i.test(page), 'Falta mensaje de envío sin cargo.');
  }
  if (path === 'blog') assert(page.includes('id="experiencias-eventos"'), 'Falta categoría de experiencias.');
  if (path === 'blog' || path.endsWith('eventos-san-isidro')) {
    for (const name of ['UAR', 'Pfizer', 'Glow Up', 'Colegio San Andrés']) assert(page.includes(name), 'Falta referencia: '+name);
    assert(page.includes('class="client-track" style="--client-count:') && page.includes('class="client-group client-copy" aria-hidden="true"'), 'Carrusel incompleto.');
    assert(page.includes('Pausar movimiento') && page.includes('prefers-reduced-motion:reduce'), 'Carrusel sin alternativa de movimiento.');
  }
  if (path === 'blog' || path.endsWith('eventos-san-isidro')) assert(page.includes('repeat(var(--client-count),minmax(0,1fr))'), 'Carrusel no admite nuevas referencias.');
  assert(!page.includes('300 empanadas'), 'Caso pendiente publicado antes de validación.');
  if (path.endsWith('eventos-san-isidro')) {
    assert(page.includes('/images/blog/ensaladas-eventos-ilustracion.webp'), 'Falta la nueva imagen ilustrativa de ensaladas.');
    assert(!page.includes('/images/blog/ensaladas-pollo-grille-la-colorada.jpg'), 'Sigue publicada la antigua foto de la mesada.');
    assert(page.includes('Propuesta de ensaladas individuales para oficinas y eventos.'), 'Falta aclaración editorial de la nueva imagen.');
    for (const id of ['consulta-evento','event-inquiry','event-date','event-guests','event-food','event-delivery']) assert(page.includes('id="'+id+'"'), 'Falta campo o sección '+id);
    assert(page.includes('encodeURIComponent') && page.includes('Enviar la consulta no confirma el pedido'), 'Flujo de WhatsApp incompleto.');
    for (const name of ['UAR', 'Pfizer', 'Glow Up']) assert(page.includes(name), 'Falta cliente: ' + name);
    assert(page.includes('https://wa.me/'), 'Falta contacto para eventos.');
  }
}
console.log('✅ Blog: rutas, SEO, imágenes y pedidos validados.');

if (siteMode === 'full') {
 const rss = readRequiredFile('blog/rss.xml');
 assert((rss.match(/<item>/g)||[]).length === 2, 'RSS debe contener ambos artículos.');
 assert(rss.includes('soluciones-gastronomicas-eventos-san-isidro/') && rss.includes('pedir-pizzas-empanadas-comida-san-isidro/'), 'RSS perdió artículos.');
 assert(!/<p class="code">/.test(readRequiredFile('carta/index.html')), 'Carta muestra códigos internos.');
} else assert(!existsSync(join(distDirectory, 'blog/rss.xml')), 'Landing expone RSS.');

// Every indexable HTML route credits web design without changing editorial/business ownership.
const designerName = 'Matias Gonzalez Bernaldo de Quiros';
const designerUrl = 'https://ar.linkedin.com/in/matias-gonzalez-bernaldo-de-quiros-he-him-his-1a78a642';
for (const [, url] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const path = new URL(url).pathname;
  const pageHtml = readRequiredFile(path === '/' ? 'index.html' : `${path.slice(1)}index.html`);
  const footerHtml = pageHtml.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? '';
  const visibleCredit = `href="${designerUrl}"`;
  assert(footerHtml.includes(visibleCredit) && footerHtml.includes(`Designed by ${designerName}</a>`), `Sin firma visible en el HTML inicial: ${url}`);
  assert(pageHtml.includes(`name="designer" content="${designerName}"`), `Sin meta designer: ${url}`);
  const nodes = [...pageHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap(([, json]) => { const data = JSON.parse(json); return data['@graph'] ?? [data]; });
  const website = nodes.find(node => node['@type'] === 'WebSite');
  const person = nodes.find(node => node['@type'] === 'Person' && node['@id'] === designerUrl);
  assert(person?.name === designerName, `Sin identidad del diseñador: ${url}`);
  assert(website?.creator?.['@id'] === designerUrl && website.creditText === `Designed by ${designerName}`, `Sin crédito de diseño del sitio: ${url}`);
  for (const node of nodes.filter(node => ['Restaurant', 'Organization', 'Product', 'BlogPosting'].includes(node['@type']))) {
    assert(node.creator?.['@id'] !== designerUrl && node.author?.['@id'] !== designerUrl, `Crédito web atribuido a contenido/negocio: ${url}`);
  }
}
assert(llms.includes('Diseño del sitio web') && llms.includes(designerUrl), 'Sin crédito de diseño en llms.txt.');
console.log('✅ Crédito de diseño e identidad LinkedIn en todas las rutas HTML y llms.txt.');
