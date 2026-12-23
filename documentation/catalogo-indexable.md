# Catálogo indexable V1

Issue #96. Origen operativo: `MENU` / `CATEGORIES` en `src/data.ts`; datos del restaurante: `SITE` en `src/site-data.ts`. No hay conexión al Excel todavía.

## Salidas de un mismo build

En modo `full`:
- `/carta/`: HTML estático completo, fotos, categorías, precios ARS y enlace al menú interactivo para armar el pedido. No necesita JavaScript para leer los productos.
- `/catalogo.json`: contrato versión `1.0`; restaurante, reglas de pedido, categorías e items con `id`, `code`, nombre, descripción, precio, moneda, imagen y URL estable. Cada item informa active, available y availability según los atributos de la fuente; available ausente representa disponibilidad desconocida. No informa cantidades de stock.
- Los adicionales son hijos de su tarta (`optional`, `requiresParent`), nunca un producto vendible por separado. La suma se sigue resolviendo en el carrito existente.
- JSON-LD Restaurant enlaza `/carta/`; la carta contiene Menu, MenuSection, MenuItem y Offer. La URL de cada plato usa su código estable como ancla de la carta, no una supuesta página independiente.
- Sitemap incluye raíz, carta y las páginas definidas en src/discovery.ts; robots referencia sitemap; llms.txt y el footer enlazan la nueva carta, y la carta enlaza el JSON.

Modificar los datos del catálogo y reconstruir actualiza todas las salidas. No editar archivos generados. No se infieren variantes, alérgenos, dietas, nutrición ni disponibilidad. La etiqueta comercial existente viaja como `label`, sin convertirla automáticamente en una certificación dietaria.

## Publicación y previews

En modo `landing` no se emiten carta ni JSON, ni se enlazan en sitemap, llms.txt o footer. El middleware de desarrollo responde 404 para esas rutas. El hosting puede aplicar su fallback de SPA a rutas inexistentes, pero el catálogo no se incluye en esos archivos HTML.

El proyecto web de Vercel se usa para previews; el proyecto separado de precios es de uso interno del local. En la web, `vercel.json` agrega `X-Robots-Tag: noindex, follow` a las respuestas. Los builds con `VERCEL=1` o Cloudflare de rama distinta de main también incluyen meta noindex y `_headers`. Las URLs canónicas siempre apuntan al dominio oficial. En dev la carta también tiene noindex.

El menú fue publicado con aprobación el 05/11/2026. Las nuevas páginas siguen el sitemap del sitio. La solicitud y verificación de indexación se sigue en #107; publicar o solicitar rastreo no confirma inclusión en Google.

## Google Business Profile

El Issue #98 registra una carga por FoodMenus verificada el 11/11/2026: 80 platos, siete secciones y lectura posterior de nombres y precios. También registra enlaces propios preferidos para retiro y entrega. Esa evidencia es histórica; esta auditoría no volvió a consultar la ficha.

La sincronización recurrente y el manejo de expiración OAuth siguen pendientes en #98. Web y listado interno consumen el catálogo publicado; una carga puntual a Google no configura actualización automática.

Fuentes oficiales revisadas en #96:
- https://support.google.com/business/answer/9455840?hl=es
- https://developers.google.com/my-business/content/update-food-menus
- https://developers.google.com/search/docs/appearance/structured-data/local-business
- https://developers.google.com/search/docs/appearance/ai-features
- https://schema.org/Menu

## Futuro asistente

El JSON es una entrada de lectura, no una API que acepta pedidos. Un futuro asistente puede buscar por códigos y preparar un borrador; precios, cantidades y adicionales deben validarse contra el catálogo vigente con lógica determinista. El usuario confirma antes de continuar por WhatsApp; eso no prueba aceptación del local, pago ni venta. No se implementaron modelo, agente ni envío automático.

## Verificación

`npm run verify` comprueba paridad con el catálogo fuente, precios, IDs, fotos, adicionales, escape de contenido, HTML/JSON-LD y separación full/landing. La preview se comprueba además con:

```
VERCEL=1 VITE_SITE_MODE=full npx vite build --outDir .verify-dist/preview
VERCEL=1 SITE_MODE=full DIST_DIR=.verify-dist/preview node scripts/verify-product.mjs
```

## Activo y disponible — Issue #99

Los dos atributos opcionales se editan en cada registro de `src/data.ts`:

```ts
{ id: '...', code: '...', active: true, available: false, /* resto de datos */ }
```

- `active: false`: archivado, fuera de oferta; preservar el registro y su ID.
- `available: false`: oculto temporalmente; al habilitarlo vuelve con el mismo ID.
- Campos sin definir: conserva la oferta actual; disponibilidad desconocida. No se marcaron masivamente platos como disponibles ni se cambiaron precios.
- `isPublicDish` es el mismo filtro para grilla, búsqueda, carta, JSON y Schema. Los registros internos nunca se borran para ocultar un plato. Las categorías vacías no contienen ofertas.
- El JSON público solo contiene platos ofrecidos; incluye `active` y `available` (null si desconocido). No es un inventario administrativo de productos archivados.

El carrito solicita `/catalogo.json` sin caché antes de abrir la confirmación. Valida el formato, recalcula precios y adicionales desde la fuente publicada y conserva cantidades. Si un plato o su adicional desapareció, retira ese renglón y avisa. Si cambió el precio o descripción, actualiza y pide revisar antes de un nuevo intento. Una respuesta inválida, fallo HTTP o timeout bloquea continuar; nunca reemplaza un error con stock disponible.

Esto valida la oferta publicada al momento de preparar la confirmación, no reserva stock ni garantiza aceptación del local. Las modificaciones de datos siguen requiriendo build/deploy; la operación instantánea desde celulares pertenece a #8/#24. No hay panel en esta entrega.

Evidencia: tests con activo/disponible false y restauración por mismo ID, exclusión HTML/JSON/Schema, cambio de precio y retirada de adicional. Prueba de navegador con servidor de fixtures aislado: producto de $20.000 a $21.000 dispara aviso sin abrir confirmación; luego available=false lo retira del carrito. No se alteró el catálogo comercial durante esas simulaciones.


## Primarias y herramienta interna — 18/11/2026

primaryOrder en src/data.ts define la selección y el orden de los platos primarios por categoría. El JSON deriva primary y primaryOrder. Milanesas y Pizzas muestran seis primarios con expansión al resto; el buscador consulta todo el menú público. Ojear toda la carta ofrece una lista compacta de categorías y precios.

La herramienta interna consume este JSON y muestra sus atributos. Su contrato y estado operativo están en [Tablero interno](tablero-interno.md). La edición desde un administrador queda en #24.

## Presentación — 01/12/2026 · ChatGPT

La carta conserva HTML indexable, categorías por anclas, precios derivados y Schema desde el mismo catálogo. Se alinea tipografía, colores y tarjetas con la identidad de la home; oculta códigos en la vista manteniendo sus anclas y atributos. CTA principal único al menú de la home, sin carrito ni nuevo canal de pedidos. Blog/RSS y metadatos: `vite/blog.ts`; sitemap/robots/llms: `vite/siteArtifacts.ts`. Las políticas robots existentes se conservan. Refs #128.

El generador de `llms.txt` enlaza el sitemap y, en modo completo, el feed RSS y los artículos desde la misma lista editorial que usa el sitemap. La guía de cotización remite a los campos del catálogo vigente y al menú de la home para pedir.

## Crédito de diseño web — 05/12/2026

Designed by Matias Gonzalez Bernaldo de Quiros. Perfil profesional verificado: https://ar.linkedin.com/in/matias-gonzalez-bernaldo-de-quiros-he-him-his-1a78a642. Este crédito corresponde al diseño del sitio web; no atribuye propiedad del negocio, autoría de artículos ni de productos.

Implementado en HTML inicial: meta designer y JSON-LD Person + WebSite.creator + creditText, enlazados al LinkedIn verificado. Las páginas enlazan al WebSite con isPartOf. Los archivos públicos de contexto para asistentes incluyen el mismo crédito. No se cambian publisher, copyright, autoría editorial o entidades comerciales. Se preservan robots, noindex y los controles de previews; llms.txt es complementario y no garantiza citas de IA ni indexación.

La firma breve del pie y su enlace a LinkedIn forman parte del HTML inicial, incluida la portada. La sección del pie con los datos del local se completa al cargar la aplicación. El nodo Person y llms.txt identifican el perfil de LinkedIn y gestión de proyectos como área profesional.

## La Colorada Cocina 3.0 · rama de prueba · #172 y #173

En modo full, las especialidades y cada sección de la carta usan menuHref. El buscador reconoce categorías y abreviaturas. Enter abre la sección completa. Los botones de empanadas permiten combinar gustos sin abrir el carrito cada vez.

La portada y la carta enlazan /catalogo.json en los metadatos HTML y JSON-LD. El campo order.draft documenta el formato v1 de src/order-draft.ts y llms.txt señala cómo descubrirlo. No se genera una página de instrucciones ni se muestran enlaces técnicos al cliente. El fragmento de URL solo contiene códigos, adicionales y cantidades. La aplicación lo consume como propuesta y lo quita de la URL. No persiste el carrito al recargar. El usuario elige sumar a lo que ya tenía. El carrito sigue revalidando antes de continuar. La coincidencia de promo requiere la selección completa y las reglas vigentes. Las mitades y las bases vegetales quedan para consulta. No hay precio histórico en el enlace.

La IA externa puede consultar order.draft. El dictado usa reconocimiento del navegador si está disponible y un intérprete local de frases limitadas, sin claves ni modelo alojado. El proveedor del navegador podría procesar audio en línea. No registrar contenido ni datos personales.

El asistente se presenta como un cocinero junto a dos acciones. Hablar inicia el dictado con un toque. Escribir abre la edición con el teclado. Si falta reconocimiento de voz se ofrece escritura y dictado desde el teclado. Las fotos de la propuesta provienen de cada plato. Editar y descartar dejan el carrito intacto. Solo Sumar al carrito incorpora la selección.

El botón Hablar habilita las señales de Web Audio. La escucha se anuncia con onstart del reconocedor. Al recibir una frase se distingue la propuesta lista de una aclaración pendiente. Cancelar descarta eventos tardíos. El control de sonido guarda la preferencia local y los estados visibles se mantienen sin audio. Los enlaces y la escritura son silenciosos.

Prueba sin envío en celular y escritorio
1. Desde cada especialidad, verificar categoría, Atrás, recarga, búsqueda y foco con Enter.
2. Sumar un gusto manual, abrir order.draft.example del catálogo en la misma pestaña y controlar subtotal, ahorro y gustos. Descartar, repetir y sumar. Editar y quitar antes del envío.
3. Comparar la selección con dictado real y con dos asistentes externos que puedan acceder al dominio. Registrar coincidencias, aclaraciones y pasos. Quedan pendientes las pruebas humanas, medición del recorrido e indexación.
4. Probar permisos, volumen, silencio, cancelación y repetición del dictado en un teléfono real. Verificar que un pedido incompleto nunca suene a éxito.

Referencias de diseño
- [Shopify, enlaces con cantidades](https://shopify.dev/docs/storefronts/mobile/build-mobile-storefront)
- [DoorDash, pasar de una conversación a una compra](https://about.doordash.com/es-us/news/openai)
- [Wendy’s FreshAI, interpretación de pedidos por voz](https://www.youtube.com/watch?v=08tMUpaAjeg)
- [Schema.org, Menu](https://schema.org/Menu)

### Descubrimiento del carrito web · #173 · prueba

En modo full, Restaurant y Menu ofrecen CreateAction para preparar una selección editable. El primer destino abre el asistente y el segundo expresa el formato de order.draft. El catálogo y llms.txt priorizan el enlace al sitio. La voz requiere compatibilidad del navegador. La interpretación por terceros depende del asistente y de su acceso al catálogo.

En producción, con VITE_PEDIDOS_WEB activo, OrderModal intenta registrar el carrito en Supabase al tocar Enviar por WhatsApp. Abrir una propuesta o sumarla al carrito no registra ese evento. Un enlace directo a mensajería saltea el registro. El clic no garantiza envío, aceptación ni cobro. Para evaluar el paso a pedidos íntegramente web, comparar referencias WEB con pedidos aceptados y entregados. El registro actual no distingue voz, texto, IA externa y navegación manual. No se modifican la recolección ni los permisos.

### Interpretación local en prueba · Cocina 3.0 · #173

El dictado y la escritura pasan por el mismo intérprete en el navegador. Reconoce saludos, pedidos informales, abreviaturas y algunos errores de escritura. Prioriza nombres completos de la carta. Ante varias coincidencias ofrece botones para precisar el plato. Las sugerencias vuelven a pasar por la validación del catálogo antes de mostrar el subtotal. Los enlaces mantienen el contrato estricto de códigos.

Probar «pizza napolitana y de provolone». Elegir dos pizzas o tocar Hablar y responder «una de cada». Verificar los dos gustos y que el carrito siga intacto hasta confirmar. Repetir eligiendo mitad y mitad. Esa variante requiere consulta al local y no se cotiza. Probar también «dos empanadas de carne» y elegir el tipo. El reconocimiento de voz depende del navegador. El intérprete no agrega llamadas a un modelo externo ni guarda transcripciones.
