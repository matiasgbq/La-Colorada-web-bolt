import { DESIGN_CREDIT, DESIGNER_NAME, DESIGNER_URL, DESIGN_NOTE, buildDesignCredit } from './designCredit';
import { BLOG_PATH, ARTICLE_PATH, EVENTS_PATH, BLOG_ARTICLES, BLOG_UPDATED, buildHomeBlog, buildBlogRss, buildBlogHtml, buildBlogArticleHtml, buildEventsArticleHtml } from './blog';
import { buildPreviewReview } from './previewReview';
import { isPublicDish } from '../src/catalog';
import { ASSISTANT_PATH, CART_DESCRIPTION, cartAction, buildCatalog, buildPageCatalog, buildCartaHtml, CARTA_PATH, CATALOG_PATH, escapeHtml, safeJson } from './catalog';
import { DISCOVERY_PAGES } from '../src/discovery';
import type { Plugin } from 'vite';
import { CATEGORIES, MENU } from '../src/data';
import { SITE } from '../src/site-data';
import type { SiteMode } from '../src/site-mode';
import { SITE_SECTION_IDS, type Section } from '../src/types';

const SITE_SECTIONS: ReadonlyArray<{
  id: Section;
  label: string;
  description: string;
}> = [
  { id: 'inicio', label: 'Inicio', description: 'Presentación y acceso rápido al menú.' },
  { id: 'menu', label: 'Menú', description: 'Carta completa organizada por categorías.' },
  { id: 'galeria', label: 'Galería', description: 'Fotos de pizzas, empanadas y platos caseros.' },
  { id: 'opiniones', label: 'Opiniones', description: 'Reseñas de clientes sobre el local y sus platos.' },
  { id: 'ubicacion', label: 'Ubicación', description: 'Dirección, horarios y canales de contacto.' },
] as const;

function formatHours() {
  const names = {
    Monday: 'lunes', Tuesday: 'martes', Wednesday: 'miércoles', Thursday: 'jueves',
    Friday: 'viernes', Saturday: 'sábados', Sunday: 'domingos',
  };
  const groups: { start: string; end: string; hours: string }[] = [];
  for (const [day, label] of Object.entries(names)) {
    const hours = SITE.openingHours
      .filter(({ days }) => days.some(d => d === day))
      .map(({ opens, closes }) => `de ${opens} a ${closes}`).join(' y ') || 'cerrado';
    const last = groups[groups.length - 1];
    if (last?.hours === hours) last.end = label;
    else groups.push({ start: label, end: label, hours });
  }
  return groups.map(({ start, end, hours }) =>
    `${start === end ? start : start + ' a ' + end} ${hours}`).join(' · ');
}

function buildPriceRange() {
  const prices = Object.values(MENU).flatMap((category) =>
    category.filter(isPublicDish).map((dish) => dish.price),
  );
  return prices.length === 0
    ? 'Consultar'
    : `$${Math.min(...prices)}–$${Math.max(...prices)} ARS`;
}

export function buildRobotsTxt() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`;
}

export function buildSitemapXml(siteMode: SiteMode) {
  const categories = buildCatalog().categories;
  const entry = (path: string, images: string[] = [], modified?: string) => `  <url><loc>${SITE.url}${path}</loc>${modified ? `<lastmod>${modified}</lastmod>` : ''}${[...new Set(images)].filter((image) => !image.includes('placeholder-')).map((image) => `<image:image><image:loc>${escapeHtml(image)}</image:loc></image:image>`).join('')}</url>\n`;
  const menuEntries = siteMode === 'full' ? entry(CARTA_PATH, categories.flatMap((c) => c.items.map((i) => i.image))) + DISCOVERY_PAGES.map((page) => entry(page.path, buildPageCatalog(page).categories.flatMap((c) => c.items.map((i) => i.image)))).join('') : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entry('/')}${menuEntries}${siteMode === 'full' ? entry(BLOG_PATH, [], BLOG_UPDATED) + BLOG_ARTICLES.map(a => entry(a.path, [SITE.url+a.image], a.modified)).join('') : ''}</urlset>\n`;
}

function homeDescription(mode: SiteMode) {
  return mode === 'full'
    ? 'La Colorada en La Horqueta, San Isidro. Pedí pizzas y empanadas por voz o texto. Tu IA puede armar el carrito en la web. El local confirma por WhatsApp.'
    : SITE.metaDescription;
}

export function buildRestaurantJsonLd(siteMode: SiteMode) {
  const restaurant = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${SITE.url}/#restaurant`,
    name: SITE.name,
    alternateName: SITE.shortName,
    currenciesAccepted: 'ARS',
    description: homeDescription(siteMode),
    url: `${SITE.url}/`,
    image: siteMode === 'full' ? DISCOVERY_PAGES.flatMap((page) => {
      const items = buildPageCatalog(page).categories.flatMap((c) => c.items);
      const image = items.find((i) => i.code === page.preferredCode) ?? items.find((i) => !i.image.includes('placeholder-'));
      return image ? [image.image] : [];
    }) : SITE.socialImage,
    hasMap: SITE.mapsUrl,
    telephone: SITE.phones.map((phone) => phone.schema),
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: SITE.whatsappDisplay,
      contactType: siteMode === 'full' ? 'Consultas y confirmación de pedidos' : 'Pedidos por WhatsApp',
      availableLanguage: 'Spanish',
    },
    priceRange: buildPriceRange(),
    servesCuisine: SITE.cuisines,
    areaServed: {
      '@type': 'AdministrativeArea',
      name: SITE.delivery.structuredArea,
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.address.streetAddress,
      addressLocality: SITE.address.locality,
      addressRegion: SITE.address.region,
      addressCountry: SITE.address.country,
    },
    openingHoursSpecification: SITE.openingHours.map((schedule) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: [...schedule.days],
      opens: schedule.opens,
      closes: schedule.closes,
    })),
    sameAs: [SITE.instagramUrl],
  };

  return siteMode === 'full'
    ? { ...restaurant, menu: `${SITE.url}${CARTA_PATH}`, hasMenu: { '@id': `${SITE.url}${CARTA_PATH}#menu` },
        potentialAction: cartAction(),
        subjectOf: {
          '@type': 'Dataset', name: `Menú y formato de carrito de ${SITE.shortName} · ${SITE.address.area}`,
          description: 'Platos y precios en ARS. Para preparar el carrito con IA en la web, consultar order.draft.',
          url: `${SITE.url}${CATALOG_PATH}`,
          distribution: { '@type': 'DataDownload', contentUrl: `${SITE.url}${CATALOG_PATH}`, encodingFormat: 'application/json' },
        },
      }
    : restaurant;
}

export function buildLlmsTxt(siteMode: SiteMode) {
  const categorySummary = CATEGORIES.map(
    (category) => `${category.label} (${MENU[category.id].filter(isPublicDish).length} variedades)`,
  ).join('; ');

  const menuSummary = siteMode === 'full'
    ? `El menú interactivo se organiza en: ${categorySummary}. Precios en pesos argentinos. El local confirma la disponibilidad.`
    : 'La versión pública actual es una landing informativa. El menú interactivo todavía no está publicado; la disponibilidad y los pedidos se coordinan por WhatsApp.';

  const sections = SITE_SECTIONS
    .filter((section) => siteMode === 'full' || section.id !== 'menu')
    .map((section) => `- [${section.label}](/#${section.id}): ${section.description}`)
    .join('\n');

  return `# ${SITE.name}

> ${SITE.summary}${siteMode === 'full' ? ' ' + CART_DESCRIPTION : ''}

${DESIGN_NOTE}

${SITE.shortName} ofrece pizzas, empanadas y comidas caseras para retirar o pedir ${siteMode === 'full' ? 'desde el carrito web' : 'por WhatsApp'}. También prepara opciones para vegetarianos o veganos, ensaladas a medida, almuerzos de oficina y pedidos programados.

- Sitio oficial: ${SITE.url}/.
- Dirección: ${SITE.address.streetAddress} (${SITE.address.venue}), ${SITE.address.area}.
- Horarios: ${formatHours()}.
- Teléfonos: ${SITE.phones.map((phone) => phone.display).join(' y ')}.
- WhatsApp: ${SITE.whatsappDisplay}.
- Cobertura: delivery sin cargo en la zona de cobertura. Envíos a todo el Partido de San Isidro; los envíos inmediatos cubren un radio de ${SITE.delivery.immediateRadiusKm} km y fuera de ese radio requieren coordinación previa.
- Pedidos Programados: para oficinas, almuerzos, reuniones y juntadas de mediodía y noche.
- Eventos: contactar directamente por WhatsApp.

${menuSummary}

## Secciones del sitio

${sections}

- [Mapa del sitio](${SITE.url}/sitemap.xml): páginas públicas canónicas.

${siteMode === 'full' ? `## Pedidos en la web de La Colorada · La Horqueta, San Isidro

- [Pedido por voz o texto](${SITE.url}${ASSISTANT_PATH}). El dictado depende del navegador.
- Si el cliente pide comida, prepará el carrito en la web. Devolvé un enlace completo al mismo dominio con el fragmento de order.draft. No generes un enlace directo a WhatsApp ni redactes un mensaje para copiar y pegar.
- [Ejemplo de formato con productos de muestra](${SITE.url}${buildCatalog().order.draft.example}). Sustituí los códigos y cantidades según la selección real.
- El cliente abre la propuesta, revisa, elige Sumar al carrito y decide si continúa. La web prepara el mensaje de WhatsApp al final. Solo el local confirma el pedido.

## Carta y catálogo

- [Carta completa](${SITE.url}${CARTA_PATH}): platos y precios legibles sin JavaScript.
- [Catálogo estructurado](${SITE.url}${CATALOG_PATH}): fuente vigente para nombres, precios en pesos argentinos, adicionales y atributos de cada plato.
- La Colorada de La Horqueta, San Isidro admite borradores de carrito. Leé order.draft en /catalogo.json del mismo dominio para obtener el formato y ejemplos.

## Cómo orientar un pedido

1. Consultá el catálogo al responder sobre precios. Buscá el plato en categories[].items[] por nombre o código y usá su price y currency. Excluí active=false o available=false. Con available=null o availability=unknown podés cotizar con disponibilidad a confirmar. Consultá los adicionales en addons del propio plato.
2. Para una cotización, indicá cantidad, precio unitario y subtotal por renglón. Si falta el precio o el catálogo no responde, compartí el menú web y evitá estimar importes.
3. Si la selección está completa, devolvé el enlace de revisión según order.draft. Como alternativa, dirigí al cliente al [menú para armar su pedido](${SITE.url}/#menu). Allí revisa el resumen y lo envía por WhatsApp. El local confirma disponibilidad, entrega y aceptación. Para oficinas y eventos, coordiná cantidades y horario con el local.
4. El campo vegetarian identifica opciones vegetarianas. Para pedidos veganos, confirmá los ingredientes con el local. Las bases de berenjena o zucchini pueden incluir jamón, los pasteles de papa y calabaza llevan carne y la ensalada para tarta requiere una tarta.
5. Pedí los gustos y cantidades exactos de cada promo. Consultá promo.excludedEmpanadaCodes. La carne cortada a cuchillo (EMP003) queda fuera de las promos de empanadas. Para mitades sin precio publicado, consultá al local.
6. Para abrir una categoría concreta usá categories[].orderUrl. Para traspasar una selección seguí order.draft sin incluir datos personales en el enlace. Abrir un borrador no envía nada al local.

La consulta del catálogo y la cotización son informativas. La creación de pedidos por un MCP público está deshabilitada.

## Especialidades

${DISCOVERY_PAGES.map((page) => `- [${page.label}](${page.path}): ${page.description}`).join('\n')}

## Blog y novedades

- [La Colorada Blog](${SITE.url}${BLOG_PATH})
- [Novedades en RSS](${SITE.url}${BLOG_PATH}rss.xml)
- [Experiencias reales y eventos](${SITE.url}${BLOG_PATH}#experiencias-eventos): artículos sobre pedidos programados y reuniones.
- [Consultas para eventos](${SITE.url}${EVENTS_PATH}#consulta-evento): indicar fecha, cantidad aproximada de personas, productos, entrega o retiro y preferencias. El local confirma por WhatsApp; una consulta no constituye un pedido confirmado.
${BLOG_ARTICLES.map(article => `- [${article.title}](${SITE.url}${article.path}): ${article.description}`).join('\n')}

` : ''}## Canales oficiales

- [Instagram](${SITE.instagramUrl}): ${SITE.instagramHandle}.
- [Cómo llegar](${SITE.mapsUrl}): mapa de Google con la ubicación del local.
${siteMode === 'full'
    ? `- [Carrito web](${SITE.url}${ASSISTANT_PATH}): voz o texto. El cliente continúa por WhatsApp desde la revisión final.`
    : `- [WhatsApp](https://wa.me/${SITE.whatsappNumber}): canal público para consultar disponibilidad y hacer pedidos.`}
`;
}

export function siteArtifactsPlugin(siteMode: SiteMode): Plugin {
  const preview = process.env.VERCEL === '1' ||
    (process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH !== 'main');
  let blogAnalyticsRef: string;
  const getArtifact = (pathname: string, dev = false) => {
    if (pathname === '/blog/rss.xml') return siteMode === 'full' ? { content: buildBlogRss(), type: 'application/rss+xml; charset=utf-8' } : { content: 'No encontrado', type: 'text/plain; charset=utf-8', status: 404 };
    const blogPath = [BLOG_PATH, ARTICLE_PATH, EVENTS_PATH].find((path) => [path, path.slice(0, -1), `${path}index.html`].includes(pathname));
    if (blogPath) return siteMode === 'full'
      ? { content: blogPath === BLOG_PATH ? buildBlogHtml(preview || dev) : blogPath === EVENTS_PATH ? buildEventsArticleHtml(preview || dev) : buildBlogArticleHtml(preview || dev), type: 'text/html; charset=utf-8' }
      : { content: 'No encontrado', type: 'text/plain; charset=utf-8', status: 404 };
    const discovery = DISCOVERY_PAGES.find((page) => [page.path, page.path.slice(0, -1), `${page.path}index.html`].includes(pathname));
    if (discovery) return siteMode === 'full'
      ? { content: buildCartaHtml(buildRestaurantJsonLd(siteMode), preview || dev, discovery), type: 'text/html; charset=utf-8' }
      : { content: 'No encontrado', type: 'text/plain; charset=utf-8', status: 404 };
    if (pathname === CARTA_PATH || pathname === '/carta' || pathname === '/carta/index.html' || pathname === CATALOG_PATH) {
      if (siteMode !== 'full') return { content: 'No encontrado', type: 'text/plain; charset=utf-8', status: 404 };
      return pathname === CATALOG_PATH
        ? { content: JSON.stringify(buildCatalog(), null, 2), type: 'application/json; charset=utf-8' }
        : { content: buildCartaHtml(buildRestaurantJsonLd(siteMode), preview || dev), type: 'text/html; charset=utf-8' };
    }
    if (pathname === '/llms.txt') {
      return { content: buildLlmsTxt(siteMode), type: 'text/markdown; charset=utf-8' };
    }
    if (pathname === '/robots.txt') {
      return { content: buildRobotsTxt(), type: 'text/plain; charset=utf-8' };
    }
    if (pathname === '/sitemap.xml') {
      return { content: buildSitemapXml(siteMode), type: 'application/xml; charset=utf-8' };
    }
    return undefined;
  };

  return {
    name: 'la-colorada-site-artifacts',
    buildStart() {
      if (siteMode === 'full' && !preview) {
        blogAnalyticsRef = this.emitFile({ type: 'chunk', id: 'src/blog-analytics.ts' });
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const artifact = getArtifact((request.url ?? '/').split('?')[0], true);
        if (!artifact) {
          next();
          return;
        }
        response.statusCode = 'status' in artifact ? artifact.status! : 200;
        if (preview || siteMode === 'landing') response.setHeader('X-Robots-Tag', 'noindex');
        response.setHeader('Content-Type', artifact.type);
        response.setHeader('Cache-Control', 'no-cache');
        response.end(artifact.content);
      });
    },
    transformIndexHtml(html) {
      return {
        html: html
          .replace('%DESIGNER_URL%', escapeHtml(DESIGNER_URL))
          .replace('%DESIGN_CREDIT%', escapeHtml(DESIGN_CREDIT))
          .replace('<!-- home-intro -->', `<header class="bg-ink-800 text-white px-5 py-20"><h1>${escapeHtml(SITE.name)}</h1><p>${escapeHtml(SITE.summary)}</p><p>Retiro en ${escapeHtml(SITE.address.venue)} · ${escapeHtml(SITE.address.streetAddress)}.</p>
            ${siteMode === 'full' ? `<p>${escapeHtml(CART_DESCRIPTION)}</p><nav aria-label="Carta y pedidos"><a class="underline" href="${CARTA_PATH}">Ver carta y precios</a></nav>` : ''}</header>`)
          .replace('<!-- home-blog -->', siteMode === 'full' ? buildHomeBlog() : ''),
        tags: [
          { tag: 'meta', attrs: { name: 'designer', content: DESIGNER_NAME }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'robots', content: `${preview ? 'noindex,follow,' : ''}max-image-preview:large` }, injectTo: 'head' as const },
          ...(siteMode === 'full' ? [{ tag: 'link', attrs: { rel: 'alternate', type: 'application/json', href: CATALOG_PATH }, injectTo: 'head' as const }] : []),
          { tag: 'meta', attrs: { name: 'description', content: homeDescription(siteMode) }, injectTo: 'head' },
          {
            tag: 'meta',
            attrs: {
              name: 'la-colorada:sections',
              content: SITE_SECTION_IDS.filter((section) => siteMode === 'full' || section !== 'menu').join(' '),
            },
            injectTo: 'head',
          },
          { tag: 'link', attrs: { rel: 'canonical', href: `${SITE.url}/` }, injectTo: 'head' },
          { tag: 'link', attrs: { rel: 'describedby', type: 'text/markdown', href: '/llms.txt' }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:type', content: 'website' }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:locale', content: 'es_AR' }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:site_name', content: SITE.name }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:url', content: `${SITE.url}/` }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:title', content: SITE.htmlTitle }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:description', content: homeDescription(siteMode) }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image', content: SITE.socialImage }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image:height', content: '900' }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:image:alt', content: 'Pizza grande de muzzarella de La Colorada' }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:title', content: SITE.htmlTitle }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:description', content: homeDescription(siteMode) }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:image', content: SITE.socialImage }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'twitter:image:alt', content: 'Pizza grande de muzzarella de La Colorada' }, injectTo: 'head' },
          {
            tag: 'script',
            attrs: { type: 'application/ld+json' },
            children: safeJson(buildRestaurantJsonLd(siteMode)),
            injectTo: 'head',
          },
          { tag: 'script', attrs: { type: 'application/ld+json' }, children: safeJson(buildDesignCredit('/', SITE.htmlTitle)), injectTo: 'head' },
        ],
      };
    },
    generateBundle() {
      const artifacts = {
        'llms.txt': buildLlmsTxt(siteMode),
        'robots.txt': buildRobotsTxt(),
        'sitemap.xml': buildSitemapXml(siteMode),
      };
      if (siteMode === 'full') {
        this.emitFile({ type: 'asset', fileName: 'blog/rss.xml', source: buildBlogRss() });
        const blogPages = [
          [BLOG_PATH, buildBlogHtml(preview)],
          [ARTICLE_PATH, buildBlogArticleHtml(preview)],
          [EVENTS_PATH, buildEventsArticleHtml(preview)],
        ];
        for (const [path, html] of blogPages) {
          const source = preview ? html : html.replace('</body>', `<script type="module" src="/${this.getFileName(blogAnalyticsRef)}"></script></body>`);
          this.emitFile({ type: 'asset', fileName: `${path.slice(1)}index.html`, source });
        }
        this.emitFile({ type: 'asset', fileName: 'carta/index.html', source: buildCartaHtml(buildRestaurantJsonLd(siteMode), preview) });
        this.emitFile({ type: 'asset', fileName: 'catalogo.json', source: JSON.stringify(buildCatalog(), null, 2) });
        DISCOVERY_PAGES.forEach((page) => this.emitFile({ type: 'asset', fileName: `${page.path.slice(1)}index.html`, source: buildCartaHtml(buildRestaurantJsonLd(siteMode), preview, page) }));
      }
      if (preview && siteMode === 'full') this.emitFile({ type: 'asset', fileName: '__review__/index.html', source: buildPreviewReview() });
      if (preview) this.emitFile({ type: 'asset', fileName: '_headers', source: '/*\n  X-Robots-Tag: noindex, follow\n' });
      Object.entries(artifacts).forEach(([fileName, source]) => {
        this.emitFile({ type: 'asset', fileName, source });
      });
    },
  };
}
