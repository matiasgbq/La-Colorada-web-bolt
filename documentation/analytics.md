# Analytics de La Colorada

Issue: https://github.com/matiasgbq/La-Colorada-web-bolt/issues/77

## Instalación y configuración

GA4: G-KBYW046E26. Propiedad: 558313622; cuenta: 411499010; flujo: 16101425887. La etiqueta se carga una vez, sólo con build de producción y hostname lacoloradacocina.com.ar o www.lacoloradacocina.com.ar. No se carga en localhost, Vercel ni otros subdominios de Cloudflare. No agregar otra etiqueta por Cloudflare o Tag Manager. Merge y publicación requieren aprobación de Matías.

Antes de publicar, en Administrar de GA4:
1. Confirmar que el flujo web corresponde al dominio y al ID anterior. Usar zona horaria Argentina y moneda ARS.
2. En Medición mejorada, desactivar clics salientes y cambios de página basados en historial. Los enlaces de pedidos contienen mensajes; no recoger sus URLs. La vista inicial se envía por la etiqueta. No enviar datos personales en URLs o etiquetas de campañas.
3. Crear definición personalizada de ámbito evento para `contact_position` (posición del botón).
4. Marcar `whatsapp_click` como evento clave. Para la tasa, usar sesiones con ese evento, no cantidad de clics ni total de eventos clave.
5. Revisar tráfico interno en modo prueba antes de excluirlo. No activar filtros definitivos sin revisar su efecto.

No se habilitan Google Signals ni personalización publicitaria. La URL de página enviada se limita a origen y ruta; no se envían query ni fragmentos. Se admite utm_source, utm_medium y utm_campaign como etiquetas de 1–80 caracteres alfanuméricos, guion o guion bajo. Ejemplo: ?utm_source=instagram&utm_medium=social&utm_campaign=perfil. No usar nombres de personas ni clientes en estas etiquetas. El referrer se limita al origen. Validar atribución en GA4 después del despliegue. La política de privacidad y la configuración de consentimiento son una revisión pendiente antes de publicación.

## Eventos

| Evento | Disparador | contact_position |
| --- | --- | --- |
| whatsapp_click | Clic en enlace de WhatsApp | hero, location, order_modal |
| phone_click | Clic en enlace de teléfono | hero, location |
| directions_click | Clic en Cómo llegar | location |

No se envían URL del enlace, teléfono, mensaje, productos, total ni datos del cliente. Los eventos no confirman conversación, llamada, visita al local, pedido ni venta.

## Validación después del despliegue

Probar instalación desde GA4/Tag Assistant, revisar una sola carga de gtag y una vista de página; comprobar los tres eventos en Tiempo real y DebugView. Cada clic debe producir un evento con la posición correspondiente y sin datos del pedido. Probar navegación a WhatsApp y teléfono; el seguimiento no bloquea los enlaces. Confirmar ausencia de la etiqueta en previews. Registrar evidencia en el Issue antes de cerrarlo.

Guía oficial: https://support.google.com/analytics/answer/9322688?hl=es

## Historial web

Piloto #161. Se conserva un solo `whatsapp_click` por clic final con `contact_position=order_modal`. El [historial de la Central](tablero-interno.md#historial-web) funciona en paralelo. GA4 queda fuera del cruce con clientes. No recibe referencias, productos, datos de contacto, domicilios ni coincidencias.

- **Carritos guardados** cuenta referencias distintas entre las dos fechas en Argentina, excluida la prueba de #161. Repetir el mismo carrito y los mismos datos sin cerrar la página conserva la referencia. Una edición o recarga puede generar otra. Los accesos directos a WhatsApp sin carrito quedan afuera. Si falla el registro, WhatsApp sigue abriendo.
- **Celulares distintos** deduplica números normalizados en todo el rango. **Sin celular** cuenta carritos sin número utilizable. Es posible que varias personas compartan un número. Los totales abarcan el período completo aunque se filtre el detalle. **Con entregas previas** exige una sola ficha activa coincidente y al menos un pedido anterior vinculado entregado. **Misma dirección de entrega** compara el texto del domicilio con el último de esos pedidos.
- Los clics no acreditan mensajes recibidos, ventas ni personas únicas. El historial es automático y no tiene marcas de recepción. Los antecedentes se recalculan al consultar, por lo que pueden cambiar al vincular pedidos. La tarea semanal sigue igual.

## Reporte de los lunes

Periodo: lunes a domingo anterior en zona horaria Argentina. Emitir reporte semanal a las 09:00 de Argentina, cuando exista acceso verificable a GA4. Identificar fecha de extracción; domingo puede contener datos aún pendientes de procesamiento.

- Sesiones totales y variación contra semana anterior.
- Sesiones por canal y fuente/medio.
- Sesiones con al menos un whatsapp_click.
- Tasa de contacto = sesiones con whatsapp_click / sesiones totales × 100. Denominador cero: sin datos, no 0%.
- Cantidad de clics en teléfono y ubicación; separar clics de sesiones.
- Una observación respaldada y una acción recomendada.

Primeras cuatro semanas completas desde validación: línea de base sin metas inventadas. Semanas incompletas se identifican y no se comparan como equivalentes. Mantener separados pedidos/ventas confirmados, que requieren otra fuente.

Se verificó acceso directo a GA4 desde Chrome el 10/10/2026. Cuenta La-Colorada; propiedad LaColoradacocina; Argentina/Buenos Aires y ARS. Asistente completado, clics salientes e historial desactivados; dimensión Posición del contacto (contact_position, ámbito evento) creada y whatsapp_click registrado como evento clave. Esa validación del 10/10 precedió a la publicación. El Issue #77 figura Publicado en el Project al 23/11/2026; para resultados actuales consultar GA4 y registrar el período. GSC Wizard rechazó la consulta por suscripción vencida; no contratar para resolverlo. MVP: reportes nativos de GA4/exportación; evolución: API oficial con acceso de lectura y automatización propia, sin intermediarios. Estado actual de la automatización y métricas a verificar en su fuente; esta auditoría documental no consultó GA4.

## Cierre MVP

Completar #77 al publicar con aprobación y verificar visitas, los tres contactos y consulta de KPIs en GA4. La automatización por API se considera evolución posterior y no condiciona la instalación inicial. El menú público opera en full desde el 05/11/2026; no aplicar la antigua condición de landing como estado actual.

## Campañas y tablero interno — 08/12/2026

`/v1` identifica la campaña `volante_v1` (QR/offline), `/o` identifica `oficinas`. El evento `flyer_visit` mide accesos de campaña V1, no escaneos únicos; `promo_add` mide agregados, no ventas. `campaign_id` y `promo_code` requieren validar recepción y dimensiones de evento en GA4 antes de reportar sus desgloses. No imputar a tráfico directo todos los accesos sin campaña: distinguir directo, otros y desconocido. En la central, `metricas.html` acepta informes agregados de propiedad GA4 558313622 y GSC sc-domain:lacoloradacocina.com.ar; consultar cada fuente con acceso autorizado, no incluir PII, no almacenar ni publicar archivos privados. Los campos de ventas quedan sin dato hasta contar con confirmación y atribución deduplicadas. La geografía GA4 es aproximada, no direcciones ni cobertura. No sumar usuarios únicos por ciudad para obtener totales. El 08/12 la vista dependía de archivos importados. La actualización siguiente incorpora lectura directa.

### Actualización al ingresar · #147 · 17/12/2026

El panel `/metricas.html` actualiza al entrar con Google, sin importación de archivos. El retorno de Supabase Auth se limita a la URL exacta de la Central. La sesión usa PKCE y se conserva en memoria al navegar entre Historial y Métricas. El ingreso por Historial conserva los permisos básicos de identidad. El exportador local es independiente de la Central.

1. La Central verifica la autorización de administración y devuelve agregados por día. La captura comenzó el 17/12/2026 en hora argentina. Ese día es parcial. Se excluye la referencia técnica de #161 y se muestran comparaciones de carritos solo con períodos completos.
2. Solo al elegir el informe de Google se solicitan `analytics.readonly` y `webmasters.readonly`. Los permisos de Google dependen de cada cuenta. El navegador consulta directamente la propiedad GA4 y el dominio GSC indicados arriba. No guarda claves en disco, no pasa el token de Google al endpoint de carritos ni incorpora datos privados en recursos públicos. Cerrar sesión limpia el informe. Un nuevo ingreso vuelve a consultar los datos.
3. Se consultan cuatro ventanas, de 7 y 28 días con sus períodos anteriores, hasta tres días antes de hoy en Argentina. GSC usa sus fechas de origen y datos finales. GA4 agrupa consultas en tres lotes. Search Console pide cuatro totales y una serie diaria. El selector usa el informe ya cargado. No se consultan frases de búsqueda, Business Profile ni ventas.
4. La tasa usa sesiones filtradas por `whatsapp_click` sobre sesiones totales. Las cifras de eventos, sesiones y carritos miden cosas diferentes. Se omiten desgloses muestreados, incompletos o sujetos a umbral. Los permisos faltantes se indican por fuente. Evitar atribuir a cero los indicadores ausentes.

### La Colorada Cocina Analytics · #147 · 21/12/2026

El resumen muestra las dos semanas anteriores de lunes a domingo según la fecha argentina de la Central. Google puede seguir procesando los últimos días. Los botones de 7 y 28 días cambian el período y la comparación del informe completo. Al abrir los carritos se conservan las fechas seleccionadas.

- Usuarios muestra usuarios totales de GA4. El desglose por ciudad muestra usuarios activos. La tasa divide sesiones con al menos un `whatsapp_click` por sesiones totales. Los cambios en tasas se expresan en puntos porcentuales. Sin denominador o sin dato verificable se muestra un guion.
- Los cuatro informes semanales de GA4 comparten el tercer lote con el desglose geográfico. Si las semanas coinciden con los períodos de siete días, se reutiliza la respuesta. Se mantienen tres solicitudes agrupadas a GA4 y cinco a Search Console por ingreso completo. El modo de carritos prescinde de ambas fuentes.
- La función `lc_resumen_carritos_web` amplía los agregados diarios. Cuenta una vez cada referencia, suma cantidades por línea y el total cotizado por carrito en pesos. El promedio divide el valor total por los carritos observados. Sin carritos queda sin definir. El conteo con celular indica cuántos registros tienen un número normalizado. No identifica personas únicas. El endpoint devuelve solo la fecha y los cuatro agregados al administrador.
- La apertura de WhatsApp puede interrumpirse. El importe corresponde a la selección del cliente antes de confirmar y no integra ventas. No se vinculan sesiones de GA4 con teléfonos, direcciones ni referencias. No se calcula una conversión de clic a venta. El conteo excluye la prueba controlada de #161.
- Los períodos incompletos muestran lo observado con su cobertura, sin extrapolar ni comparar hasta disponer de dos períodos completos. El primer día fue parcial. Hoy figura aparte. Las cifras reales permanecen en el panel privado.

### Exportador local opcional

`python3 scripts/export-web-metrics.py > /ruta/privada/metricas.json` consulta GA4 Data API y Search Console API directamente (sin librerías ni suscripciones). Requiere variable de entorno local GOOGLE_ACCESS_TOKEN con permisos de lectura `analytics.readonly` y `webmasters.readonly`, acceso a ambas propiedades y APIs habilitadas. No pegar el token en chat ni guardarlo en Git. Por defecto termina 3 días antes de hoy; `--end AAAA-MM-DD` permite seleccionar otro cierre. Exporta 7/28 días y períodos previos. No genera ceros por filas ausentes, ni exporta consultas de búsqueda automáticamente por privacidad. Los desgloses de campaña usan atribución de sesión GA4, no la dimensión de evento personalizada; las métricas pueden diferir. Exporta geografía agregada y coordenadas aproximadas solo de ciudades conocidas; no direcciones. No consulta GBP ni ventas. No ejecutado contra Google aún; validar permisos, compatibilidad de métricas y cifras con los informes originales. Docs: https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport y https://developers.google.com/webmaster-tools/v1/searchanalytics/query.

### Recorrido del carrito · Cocina 3.0

La rama incluye la migración 20261223213000_lc_recorrido_carrito.sql y cambios en la-colorada-pedidos-web pendientes de activación en producción. Tras aprobación, aplicar en orden migración, función, Central y web con VITE_PEDIDOS_WEB=true y VITE_CART_METRICS=true. Para detener nuevas señales recompilar la web con VITE_CART_METRICS=false. La captura final existente funciona por separado. Verificar con un carrito controlado que haya un inicio, una revisión y un clic aunque se reintente. Comprobar la referencia en la Central con un pedido autorizado. No reconstruir inicios anteriores a la activación.

- Un UUID aleatorio por carrito en memoria. Vaciar o recargar reinicia. Origen del primer agregado manual, propuesta de voz, propuesta por texto o enlace. Un enlace no prueba autoría de IA. Ningún audio, texto libre, contacto ni contenido del pedido se envía en los eventos nuevos. La referencia UUID permite asociarlos al registro web que sí puede tener datos personales. Acceso al resumen solo para administración.
- Se agrupa por primer evento recibido en hora argentina. Si se pierde el inicio, el clic implica revisión e inicio. Los reintentos y cambios de referencia se agrupan. Abandono estimado desde 24 horas sin clic, reversible con un clic posterior. Incluye carritos vaciados. Dentro de las 24 horas se muestran pendientes.
- El clic no confirma envío ni pago. Guardado requiere la fila web. El enlace al pedido local exige una referencia corta única al inicio de notas. Se admiten hasta siete días entre pasos y cinco minutos de tolerancia por desorden. Se excluyen colisiones y la prueba histórica de #161. Se consultan 59 fechas de inicio, sin purga automática. Definir retención antes de activar.
- Las señales públicas pueden perderse, falsificarse o quedar bloqueadas. La cobertura de referencias depende de la carga del local. No usar como contabilidad ni asumir que los pedidos todavía abiertos se perdieron.
