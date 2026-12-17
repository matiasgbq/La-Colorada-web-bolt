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

## Cotejo de carritos con WhatsApp · piloto #161

El clic final del carrito mantiene el único `whatsapp_click` con `contact_position=order_modal`. Al habilitar el piloto, en paralelo se intenta guardar una copia del carrito en [Pedidos de la página](tablero-interno.md#pedidos-de-la-página). GA4 nunca recibe la referencia, los renglones ni el resultado de la revisión.

- **Carritos únicos del día** cuenta referencias guardadas al continuar hacia WhatsApp. Un reintento con el mismo carrito abierto conserva la referencia. Una modificación del contenido o recarga de la página puede generar otra. Si la captura falla, el mensaje igual puede llegar.
- **Porcentaje con WhatsApp recibido** divide las referencias marcadas como recibidas por el equipo por todos los carritos registrados el día del clic en Argentina. Queda provisional mientras haya pendientes. Sin registros se muestra una raya. Un error de consulta deja el indicador sin datos.
- Los enlaces directos, las sesiones de GA4 y los mensajes sin referencia quedan fuera del cálculo. La revisión humana acredita recepción del mensaje. La aceptación del pedido, su preparación y el cobro se verifican por separado. El piloto no alimenta ventas ni cambia la tarea semanal.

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

`/v1` identifica la campaña `volante_v1` (QR/offline), `/o` identifica `oficinas`. El evento `flyer_visit` mide accesos de campaña V1, no escaneos únicos; `promo_add` mide agregados, no ventas. `campaign_id` y `promo_code` requieren validar recepción y dimensiones de evento en GA4 antes de reportar sus desgloses. No imputar a tráfico directo todos los accesos sin campaña: distinguir directo, otros y desconocido. En la central, `metricas.html` acepta informes agregados de propiedad GA4 558313622 y GSC sc-domain:lacoloradacocina.com.ar; consultar cada fuente con acceso autorizado, no incluir PII, no almacenar ni publicar archivos privados. Los campos de ventas quedan sin dato hasta contar con confirmación y atribución deduplicadas. La geografía GA4 es aproximada, no direcciones ni cobertura. No sumar usuarios únicos por ciudad para obtener totales. La captura y visualización no equivalen a sincronización automática.

### Exportador local (preview V2)

`python3 scripts/export-web-metrics.py > /ruta/privada/metricas.json` consulta GA4 Data API y Search Console API directamente (sin librerías ni suscripciones). Requiere variable de entorno local GOOGLE_ACCESS_TOKEN con permisos de lectura `analytics.readonly` y `webmasters.readonly`, acceso a ambas propiedades y APIs habilitadas. No pegar el token en chat ni guardarlo en Git. Por defecto termina 3 días antes de hoy; `--end AAAA-MM-DD` permite seleccionar otro cierre. Exporta 7/28 días y períodos previos. No genera ceros por filas ausentes, ni exporta consultas de búsqueda automáticamente por privacidad. Los desgloses de campaña usan atribución de sesión GA4, no la dimensión de evento personalizada; las métricas pueden diferir. Exporta geografía agregada y coordenadas aproximadas solo de ciudades conocidas; no direcciones. No consulta GBP ni ventas. No ejecutado contra Google aún; validar permisos, compatibilidad de métricas y cifras con los informes originales. Docs: https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport y https://developers.google.com/webmaster-tools/v1/searchanalytics/query.
