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

## Métricas web · #147 · 21/12/2026

En [Métricas web](https://la-colorada-precios-local.vercel.app/metricas.html), **Continuar con Google** consulta la Central, Analytics y Search Console con la cuenta del administrador. Si ya se ingresó desde Historial solo con identidad, aparecen los carritos y **Ver visitas con Google** permite autorizar la lectura de las otras fuentes. No se requieren archivos, cargas ni revisiones.

La vista inicial compara la semana pasada de lunes a domingo con la anterior. Los botones de 7 y 28 días cambian todo el informe y dejan tres días de margen por el procesamiento de Google. **Ver carritos del período** abre el detalle de esas fechas en Historial. **Carritos hoy** abre el día en curso. El guion indica que falta medición, el asterisco indica el primer día parcial y el cero indica medición sin registros.

La página muestra el estado de cada fuente. Mientras está visible, vuelve a consultar el resumen de carritos cada minuto y reutiliza los datos de Google en memoria hasta 20 minutos dentro del mismo día. Los períodos ya cargados no requieren nuevas consultas a Google. Si una fuente falla, se conservan las demás. El mapa mantiene el mínimo de cinco sesiones por ciudad. [Fuentes y permisos](analytics.md) · Verificación de producción en #147.

El acceso de administración se valida en cada consulta de carritos. Publicar la migración `lc_historial_carritos_rango` después de `lc_resumen_carritos_web`, luego la función `la-colorada-pedidos-web` y finalmente la Central. La consulta de métricas entrega agregados. Solo la consulta del historial con autorización de administración devuelve datos de contacto. Las vistas previas no consultan datos privados.

## Historial web

Piloto #161 de la iniciativa #29. **Activo en producción desde el 17/12/2026**. El piloto registra carritos en una tabla privada de la Central. La atención y la confirmación siguen por WhatsApp. El Issue #161 identifica la prueba técnica que debe excluirse al analizar demanda.

1. El cliente revisa el carrito validado. El celular con código de área es opcional. Solo **Enviar por WhatsApp** dispara la copia y abre el mensaje habitual con la referencia `WEB-XXXX-XXXX`. El ingreso no depende de una sesión abierta del personal. Una caída de la captura no bloquea el enlace.
2. [Historial](https://la-colorada-precios-local.vercel.app/pedidos-web.html#local) permite buscar los últimos 200 **Pedidos del local** por nombre o estado. En **Carritos web**, elegir Hoy, Últimos 7 días (inicial), Últimos 28 días, Semana pasada o Desde y Hasta (hasta 366 días inclusive). Las fechas usan hora argentina. Si incluyen hoy, la vista se actualiza cada 30 segundos mientras esté visible. Al cambiar de pantalla, la Central abre otra pestaña solo si hay un pedido en edición para proteger el borrador.
3. El operador ve la hora, el detalle y el total del carrito. Solo administración ve las coincidencias por celular, puede buscar por los últimos dígitos y desplegar el número y los domicilios. Los botones de revisión se retiraron a pedido de Matías el 17/12/2026. No hay trabajo pendiente para el equipo por un clic web.

### Ingreso del equipo (#163)

- En [Historial web](https://la-colorada-precios-local.vercel.app/pedidos-web.html), elegir **Continuar con Google** y volver en la misma pestaña. Si el navegador de una app impide elegir cuenta, abrir el enlace en Chrome o Safari. Las cuentas existentes conservan **Usar correo y contraseña**.
- La URL de retorno en Supabase Auth es exactamente la de ese enlace, sin comodines. El verificador PKCE queda temporalmente en esa pestaña y se consume en el regreso. La sesión del historial se mantiene en memoria. Usar **Cerrar sesión** al terminar en un dispositivo compartido.
- La función consulta la identidad confirmada en Auth antes de cada lectura. Para la lista privada de administración del historial exige una identidad Google verificada con el mismo correo de la cuenta. La tabla `lc_historial_google_admins` solo da lectura completa de esta vista. Para retirarla, desactivar la entrada y verificar si la persona ya tenía además una membresía operativa vigente. La lista se gestiona fuera del repositorio.
- Se conservan los roles de miembros activos por identificador. Iniciar sesión con Google no habilita por sí solo el historial ni modifica permisos del conector, CRM o cocina. Publicar en orden la migración `lc_historial_google`, la función y la Central. Ver #163 para el estado de validación.

### Cómo se compara

- El ingreso admite formatos frecuentes de Argentina con código de área, incluyendo los prefijos nacionales e internacionales habituales. Se conserva la [numeración nacional de diez dígitos](https://www.argentina.gob.ar/pais/codigo-telefonia). Sin un número utilizable se registra el carrito sin celular ni dirección. El pago y las notas van solo en el mensaje de WhatsApp.
- Al consultar el historial privado se busca una sola ficha activa con el teléfono normalizado del CRM (#125). Solo se cuentan pedidos anteriores al clic, explícitamente vinculados y en estado entregado. Se toma el destino del último de esos pedidos, o la dirección verificada vinculada a ese pedido si falta el texto original. No se infiere identidad por nombre ni se elige la dirección principal de otra entrega.
- Los carritos web anteriores se distinguen de los pedidos entregados. Si solo hay un antecedente web, se etiqueta como tal. Si hay varias fichas con el mismo número no se atribuyen antecedentes. El cotejo del texto ignora mayúsculas, acentos y puntuación básica, conserva altura, localidad y unidad, y omite retiros y datos insuficientes. No verifica geográficamente el domicilio.
- El teléfono es declarado por el visitante. Ningún dato previo se devuelve a la web ni se usa para autocompletar. No se modifican clientes, pedidos operativos, cocina ni pagos. Ver [definición de indicadores](analytics.md#historial-web).

### Activación y reversión

- El plazo de conservación está pendiente de definición. Se requieren las migraciones privadas de miembros (#123) y CRM (#125). El piloto no modifica sus tablas ni sus permisos.
- La migración `lc_pedidos_web_piloto` ya se aplicó en el proyecto compartido. Ver #162 antes de sincronizar versiones. Desplegar `la-colorada-pedidos-web` con las dependencias de `src/catalog.ts` y `src/cart-items.ts`.
- El POST anónimo valida el catálogo y no consulta clientes ni devuelve coincidencias. La tabla tiene RLS y acceso exclusivo del servidor. GET exige usuario verificado y permiso del equipo. Solo el rol administrador puede leer datos de contacto y antecedentes. No se concede acceso por registrar un carrito. El ingreso admite hasta 120 altas por minuto. Si el día supera 500 carritos o llega truncado, no se presentan totales parciales.
- Validar el rechazo anónimo y la separación de roles en la Central con la captura apagada. Después habilitar `VITE_PEDIDOS_WEB=true` en el build de producción de Cloudflare Pages. Solo actúa en el dominio oficial y www. Usar una prueba acordada y distinguirla del tráfico comercial. Las previews no escriben datos reales.
- Para desactivar, quitar la variable o ponerla en `false` y reconstruir la web. Si es necesario frenar también pestañas antiguas, cerrar el ingreso del lado servidor.

### Delivery · #168 · 21/12/2026 · En prueba

En Listos y En camino, los pedidos con dirección de reparto muestran **Preparar enlace para delivery**. El local verifica dirección, localidad, contacto y notas antes de compartir. La dirección sin partido explícito usa el criterio de la Central y puede necesitar corrección. El equipo entra con su cuenta habilitada y genera, copia o comparte el enlace por un canal privado. Reemplazarlo invalida el anterior. Caduca a las cuatro horas, al cerrar, cambiar cliente o dirección, o volver a preparación.

El repartidor abre el enlace sin cuenta, consulta los datos del reparto y abre Maps desde su ubicación. **Recibí el pedido** registra Salió. **Entregado** requiere confirmar la entrega al cliente. Ningún paso registra un cobro. La Central refleja los cambios en su siguiente actualización. El enlace otorga acceso a quien lo tenga. No incluir notas privadas en la comanda.

Para activar, aplicar primero la migración 20261221225500_delivery.sql de Supabase y desplegar la Central. Probar con cuenta operativa y comanda de prueba en celular. Prueba aislada desde la raíz con Node 24, @electric-sql/pglite 0.3.14 y jsdom 26 instalados mediante npm install --no-save --package-lock=false, ejecutando node tests/delivery.mjs. No usa datos reales. El enlace limita las nuevas funciones a un pedido. Revisar por separado las políticas históricas de lectura anónima de la Central.

### Cocina 3.0 · Del carrito a la entrega (#147, #173)

En Central → Métricas web, el administrador puede filtrar los inicios por hoy, 7 o 28 días hasta hoy (Argentina) y por origen. Este selector es independiente del período de los informes de Google. En previews se muestra una simulación rotulada, sin consultar pedidos privados.

Cuando el mensaje de WhatsApp incluya una referencia, pegar WEB-1234-ABCD o la línea completa en Nuevo pedido → Referencia web. El campo es opcional. La Central antepone el código a las notas. Si se carga por otra vía, conservarlo al principio, separado por un espacio. No duplicar pedidos para asociarlos.

Para evaluar el lanzamiento, comparar primero clics con guardados y después guardados con vinculados. Si hay diferencias, revisar errores de registro y la carga de referencias antes de interpretar las entregas. Un pedido recibido queda vinculado. Se infiere aceptación al entrar en preparación o una etapa posterior, incluso si luego se cancela. Solo cuenta como entregado con estado actual entregado. No hay lanzamiento automático. Ver límites y activación en analytics.md.
