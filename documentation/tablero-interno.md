# Herramienta interna de La Colorada

## Central de pedidos y agentes · 15/12/2026

La central guarda pedidos e ítems en Supabase. La API de agentes desplegada es la Edge Function `la-colorada-mcp`. El acceso requiere OAuth, operador y cliente autorizados. El alta del complemento y el consentimiento del usuario son pasos distintos. Al verificar el 15/12 las dos listas de autorización estaban vacías. Para probar la conexión, iniciar sesión y ejecutar primero `consultar_reglas` y una consulta de catálogo. Comprobar una carga con la próxima comanda autorizada y verificar el ID en la central.

Consultá consultar_reglas al comenzar. Si el operador pide verificar una comanda, usá consultar_pedidos y compará dirección, cantidades, sabores y total. Una consulta no autoriza duplicar un pedido.

Para cargar un pedido, leé la comanda y buscá los códigos en consultar_catalogo. Si la altura, localidad, sabor o cantidad son ambiguos, pedí sólo el dato que falta. Para delivery usá validar_direccion y corroborá calle, altura y localidad con el operador. La herramienta propone una búsqueda en el mapa. Para retiro indicá retiro en local.

Cotizá con cotizar_pedido y pasá sus mismos ítems y cotizacion_id a crear_pedido. Generá un UUID request_id por operación y conservá ese valor para reintentos del mismo pedido. Ante cotización vencida, volvé a cotizar y comunicá cualquier cambio de precio antes de cargar. Informá ID, total y estado devueltos por la central. Si la respuesta es incierta, verificá el pedido antes de reintentar. Para corregir un domicilio de un pedido existente usá corregir_direccion con el ID verificado y la dirección confirmada. Si falta conexión o autorización, indicá el bloqueo y conservá los datos como borrador.

## Antecedentes del panel de mostrador · noviembre de 2026

Desde el 18/11/2026 el personal usa https://la-colorada-precios-local.vercel.app/ en la computadora del local. Es la base que Matías quiere evolucionar a un tablero de trabajo interno.

La implementación está en tools/precios-local. El proyecto Vercel la-colorada-precios-local despliega main desde esa carpeta. El sitio para clientes está en Cloudflare Pages y el proyecto Vercel de la web conserva su función de preview.

Hoy permite consultar precios, buscar por nombre/código, filtrar categorías y ver los atributos Veggie y Primaria. Las filas marcadas Primaria van primero dentro de cada categoría; al ver Todo se pueden expandir o contraer las secciones individualmente o todas juntas. Al buscar, las secciones con coincidencias se abren para mostrar resultados; la elección de secciones plegadas se conserva durante los refrescos de datos en la misma pestaña. La calculadora de mostrador permite agregar platos, sumar/restar unidades, elegir ensalada con una tarta, preparar pizzas mitad y mitad y vaciar con confirmación. La sección mitad y mitad está plegada por defecto; se eligen dos variedades de pizza (no fainá), se toma el 50 % del precio de cada pizza entera publicada, se suman ambos importes y se redondea al peso. No hay selector de política de cobro. El total se calcula con los precios unitarios tomados al agregar cada renglón.

La lista consulta el catálogo público oficial al abrir, al volver a la pestaña, al actualizar manualmente y cada cinco minutos mientras está visible. Filtra los platos ofrecidos y usa los mismos IDs y precios. Los renglones ya agregados conservan el precio que tomaron al agregarse; una actualización de la lista no recalcula ese pedido.

El pedido vive en memoria de la pestaña y se pierde al recargar o cerrar. La calculadora actual no genera registros compartidos, tickets, estados de cocina ni mensajes de WhatsApp.

## Acceso y datos

El enlace está destinado al uso interno y actualmente abre sin iniciar sesión. Tiene noindex, nofollow. Al desarrollar funciones con pedidos y datos personales, definir acceso del personal, persistencia y visibilidad por rol junto con #8/#24/#29 antes de exponer esos datos.

## Objetivo del desarrollo interno — visión abierta (23/11/2026)

El propósito es contar con **un lugar de trabajo interno compartido y simple**, partiendo de la herramienta de precios actual. No se adoptó todavía un diseño definitivo ni se decidió cómo se implementará cada módulo. Los ejemplos siguientes son hipótesis de evolución que habrá que validar con la operación real, sin añadir complejidad innecesaria.

## Visión de Matías — 23/11/2026

Evolucionar esta misma herramienta para que quien atiende en el local pueda gestionar el trabajo cotidiano desde la computadora.

- Tomar pedidos de mostrador o teléfono y generar su ticket.
- Ver pedidos pendientes de preparar, retirar, enviar y entregar.
- Tener una vista de cocina con los platos que hay que preparar y cambios de estado.
- Recibir mensajes de WhatsApp mediante una integración autorizada y preparar pedidos estructurados para revisión.
- Compartir los pedidos entre mostrador y cocina usando el mismo catálogo y los mismos códigos.

Estas capacidades quedan en Backlog/Discovery dentro de #29. La impresora y el formato del ticket, estados definitivos, flujo de aceptación, usuarios y conexión de WhatsApp se definen con Matías y el equipo. El soporte MCP y los agentes se conectarán a las mismas reglas de negocio cuando existan esas operaciones.

## Próximo alcance a definir

Retomar #29 y relevar un pedido real de mostrador y uno telefónico de principio a fin. Definir cuándo se guarda, quién acepta, cómo llega a cocina, qué se imprime y cómo se cierra. Decidir persistencia, control de acceso y tratamiento de reintentos antes de implementar el primer pedido compartido.

La conexión de Supabase y las herramientas disponibles de n8n son capacidades de desarrollo; su disponibilidad no demuestra que la central o la integración de WhatsApp estén implementadas.

## Mantenimiento y estado documental

El código de `tools/precios-local/` determina las funciones actualmente disponibles. Este documento describe su operación y la visión, pero no replica el catálogo ni sus precios: esa fuente vigente es `src/data.ts` y el JSON publicado. **Cada PR que altere el panel debe ajustar su descripción operativa en este documento y, si corresponde, el resumen del README**, siguiendo `AGENTS.md` y la plantilla de PR, sin esperar una solicitud manual de Matías. Mantener la evidencia histórica de abajo sin editarla retroactivamente.

## Evidencia de la auditoría — 23/11/2026

Main auditado en c200ab6 (PR #114), con #111 y #112 también fusionadas. La página interna y su API devolvieron 80 platos más el adicional; el catálogo oficial expone 12 primarios. La documentación de uso de #115 seguía en borrador y se incorpora en la PR de esta auditoría. El flujo del carrusel #116 continúa como borrador separado.

El directorio de trabajo original permanece en una rama antigua con modificaciones locales ajenas; la auditoría se realizó en un worktree desde main para preservarlas.

No se verificaron métricas de GA4, indexación efectiva de Google ni la ficha de Business Profile en esta auditoría. Sus estados se siguen en #79, #107 y #98.

## Evolución posterior a esa auditoría — 23/11/2026

- PR #119 incorporó al panel interno una sección plegable «Pizza mitad y mitad» para pedidos de mostrador.
- Refinamiento posterior: regla única **50 % de cada variedad**, sin regla alternativa del precio más alto y sin incluir fainá. Se conserva el precio de cada renglón al agregarlo; sin histórico de pedidos ni sincronización con cocina.
- Los Issues #8, #24, #29 y #120 expresan posibles próximos desarrollos; no equivalen a funcionalidades publicadas.

## Métricas web V2 — 08/12/2026 (PR de preview, #147)

Nueva entrada `Métricas web` en la central: KPIs, comparación 7/28 días, campañas /v1 y /o, directo/otros/sin atribución, embudo de sesiones, tendencia diaria, mapa esquemático de ciudades con coordenadas aproximadas, SEO, dispositivos, páginas, promos, Business Profile y pedidos confirmados. Importa informes privados JSON v1 GSC o v2 multif fuente únicamente en memoria de la pestaña; no se publican datos comerciales ni se consulta la API de pedidos. Mapa con umbral de 5 sesiones por ciudad, sin direcciones; coordenadas ausentes permanecen sin dibujar. Plantilla vacía, no datos simulados. `—` significa no disponible. Pendiente conexión de lectura privada y sincronización oficial GA4/GSC/GBP/central, validación en navegador y aprobación de merge. Ejecutar `node tools/precios-local/metrics-model.test.js` para reglas de datos.

Exportador local opcional en `scripts/export-web-metrics.py`; produce informe privado desde APIs oficiales GA4/GSC, requiere OAuth de lectura y verificación real. No publica el archivo ni credenciales. Pruebas del modelo incluidas en `npm run verify`.
