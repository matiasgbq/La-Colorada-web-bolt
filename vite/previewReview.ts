// Visual QA only: emitted in noindex previews, never in production or sitemap.
export function buildPreviewReview() {
  const pages = ['/blog/', '/blog/pedir-pizzas-empanadas-comida-san-isidro/', '/blog/soluciones-gastronomicas-eventos-san-isidro/', '/carta/'];
  return `<!doctype html><html lang="es"><head><meta charset="UTF-8"><meta name="robots" content="noindex,nofollow"><title>Revisión responsive</title><style>body{font:16px system-ui;margin:20px}iframe{display:block;border:1px solid #888;margin-bottom:30px;height:900px}h2{margin-top:40px}</style></head><body><h1>Revisión responsive · solo preview</h1>${pages.map(path=>`<h2>${path}</h2>${[360,768,1440].map(width=>`<h3>${width} px</h3><iframe title="${path} · ${width}px" width="${width}" src="${path}"></iframe>`).join('')}`).join('')}</body></html>`;
}
