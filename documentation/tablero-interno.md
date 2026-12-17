# Herramienta interna de La Colorada

## Mostrador · antecedentes de noviembre de 2026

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

## Pedidos de la página

Piloto #161 de la iniciativa #29. **En prueba local, pendiente de aprobación y activación.** La Central actual ya guarda pedidos en Supabase y tiene una vista de cocina. La descripción de la calculadora de noviembre es histórica.

1. En la web, el cliente revisa el carrito validado. Solo al pulsar **Enviar por WhatsApp** se intenta enviar la copia y se abre el enlace habitual con la referencia `WEB-XXXX-XXXX`. Cerrar el diálogo o pulsar un enlace sin carrito no genera registros.
2. En la Central, abrir **Pedidos de la página**. Se conserva la pestaña del mostrador. Ingresar con una cuenta del equipo habilitada. La bandeja abre el día de Argentina y se actualiza cada 30 segundos mientras está visible en la fecha actual. Para un mensaje tardío elegir la fecha del clic.
3. Buscar la referencia del mensaje recibido y comparar platos, variantes y cantidades. Si coincide, pulsar **Marcar WhatsApp recibido**. Si todavía hay dudas dejar **A verificar**. Usar **Sin mensaje** únicamente después de revisar el chat. **Volver a verificar** permite corregir. Si otro operador cambió la marca, actualizar y volver a revisar.
4. Acordar el pedido por WhatsApp y continuar con el procedimiento normal del local. La bandeja no crea comandas, no cambia estados operativos y no registra pagos. Si el cliente editó el texto o falta una copia, atender el mensaje igualmente. [Indicadores y límites](analytics.md#cotejo-de-carritos-con-whatsapp--piloto-161).

### Activación y reversión

- Validar con Matías el alcance y los operadores. La captura conserva referencia, fecha, platos, cantidades, variantes y precios recalculados desde el catálogo. Dirección, datos de pago y notas se quedan en WhatsApp. La marca guarda quién revisó y cuándo.
- Tras aprobación, aplicar solo la migración `lc_pedidos_web_piloto` y desplegar la función `la-colorada-pedidos-web` en el Supabase de la Central. Incluir las dependencias de `src/catalog.ts` y `src/cart-items.ts`. Revisar primero el historial remoto. No aplicar otras migraciones ni cambiar la configuración global de Auth.
- El POST de la web es anónimo, validado como entrada no confiable y sin lectura. La tabla aislada tiene RLS y permisos exclusivos del servidor. La función exige identidad verificada y membresía activa de operador o administrador en `la_colorada_mcp_members` para leer y revisar. No concede accesos. El piloto limita altas a 120 por minuto y evita informar totales parciales si la consulta del día supera 500 registros o llega truncada.
- Verificar acceso autorizado y rechazo anónimo en la Central publicada con la captura apagada. Recién entonces habilitar `VITE_PEDIDOS_WEB=true` en el build de producción de Cloudflare Pages. Solo actúa en el dominio oficial y www. Probar una referencia acordada con el equipo, cotejar reintento, cantidades y ausencia en cocina. Identificar esas pruebas al interpretar el día. Los previews no escriben datos reales.
- Para desactivar, quitar la variable o ponerla en `false` y reconstruir la web. Deshabilitar el ingreso en el servidor si fuera necesario detener también clientes con una versión anterior abierta. Conservar las revisiones. Verificar periódicamente el volumen y acordar la retención antes de ampliar el piloto.
