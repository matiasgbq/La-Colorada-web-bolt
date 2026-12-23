import { designCreditHtml, DESIGNER_URL, DESIGN_CREDIT } from './designCredit';
import { SITE } from '../src/site-data';

export function buildDraftGuide(preview: boolean) {
  return `<!doctype html><html lang="es-AR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Prepará tu carrito con IA | La Colorada</title>
<link rel="canonical" href="${SITE.url}/pedido-ia/">
${preview ? '<meta name="robots" content="noindex,follow">' : ''}
<style>body{font:1.05rem/1.55 system-ui;color:#302322;background:#fffaf3;margin:5vh auto;max-width:40rem;padding:1rem}a,h1{color:#941832}code,blockquote{overflow-wrap:anywhere;background:white}blockquote{border-left:4px solid #941832;margin:1rem 0;padding:1rem}a{font-weight:700}h1{line-height:1.1}</style>${designCreditHtml("/pedido-ia/", "Prepará tu carrito con IA")}</head>
<body><main><a href="/#menu">← Ir al menú</a><h1>Pedí con tu asistente de IA</h1>
<p>Copiá este mensaje en un asistente que pueda leer páginas web y cambiale los gustos a tu manera.</p>
<blockquote>Leé <span id="guide-url">${SITE.url}/pedido-ia/</span> y su catálogo. Quiero una muzza y seis empanadas, dos picantes, tres de roquefort y una de jamón y queso. Revisá las promos y devolveme un enlace para revisar el carrito. Preguntame si falta algo.</blockquote>
<p><a href="/#pedido=v1,PIZ001:1,EMP002:2,EMP008:3,EMP007:1">Probar el ejemplo sin enviar nada →</a></p>
<h2>Guía para asistentes · v1</h2>
<ol><li>Leé <a href="/catalogo.json">el catálogo en pesos argentinos</a>. Usá productos activos y disponibles o con disponibilidad desconocida (null). No prometas stock.</li>
<li>Usá el mismo origen de esta guía y agregá <code>/#pedido=v1,PIZ001:1,EMP002:2,EMP008:3,EMP007:1</code> reemplazando cada código y cantidad. Separá con comas, sin espacios. Máximo 99 unidades en total. Los repetidos se suman. Para una tarta con su adicional usá <code>TAR001+ADI001:1</code>.</li>
<li>Desglosá promos en pizzas y gustos individuales. La web propone el descuento si el conjunto completo coincide y cumple las restricciones. EMP003 queda fuera de estas promos. Si falta un gusto, hay dudas o un código cambió, preguntá. Para mitades o elección de vegetal consultá al local.</li>
<li>Omití precios, texto libre y datos personales del enlace. Mostrá la estimación como provisoria. Ante cambios prevalecen los precios de la web. La persona revisa, suma y decide si envía por WhatsApp. Solo el local confirma.</li></ol>
<p>Si el enlace falla, elegí los platos en <a href="/carta/">la carta con precios</a> o <a href="/#asistente">dictá tu pedido</a>.</p></main><footer><a lang="en" href="${DESIGNER_URL}">${DESIGN_CREDIT}</a></footer><script>document.getElementById("guide-url").textContent=location.origin+"/pedido-ia/"</script></body></html>`;
}
