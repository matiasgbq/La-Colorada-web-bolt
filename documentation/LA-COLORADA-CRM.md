# La Colorada CRM — v0.1
Fecha: 01/12/2026. Esquema aplicado y permisos verificados en el mismo Supabase de Central de Pedidos. No se cargaron clientes inferidos ni se modificaron pedidos existentes.

## Protocolo operativo de ChatGPT
Cuando el operador diga «clientes de La Colorada», «nuevo cliente», «guardá este cliente» o dé datos de un cliente conocido en una comanda:
1. Consultar el CRM privado por nombre, alias, teléfono y dirección aportada. Normalizar mayúsculas, tildes, espacios y formato telefónico en la búsqueda. Mostrar candidatos si hay ambigüedad. Nunca fusionar personas automáticamente.
2. Si hay una coincidencia inequívoca, actualizar solamente los campos proporcionados. Si no existe, crear ficha con nombre/referencia, tipo si se conoce y fuente. No inventar información. No almacenar datos innecesarios o sensibles.
3. Guardar alias, direcciones múltiples, referencias y zona de reparto en tablas correspondientes. La dirección original se conserva; localidad, partido, calle, altura y unidad son campos separados. Estado inicial pendiente; registrar evidencia y fecha al confirmar dirección con operador o mapa. No elegir una localidad solo por coincidencia de nombre de calle. Verificar respecto del local en Blanco Encalada 2229, Béccar. Ante ambigüedad pedir confirmación.
4. Consultar pedidos existentes y vincular por ID solo con evidencia suficiente. No alterar ni duplicar pedidos históricos. En próximos pedidos consultar CRM primero y reutilizar dirección confirmada solo si corresponde a esa entrega.
5. Releer filas creadas/actualizadas y confirmar al operador. La conversación no es fuente canónica: Supabase lo es.

## Tablas
- la_colorada_clientes: ficha, tipo, contacto, teléfono, email, notas operativas, fuente, activo.
- la_colorada_cliente_alias: alias por cliente; pueden coincidir entre distintos clientes.
- la_colorada_cliente_direcciones: múltiples domicilios, principal opcional, verificación y referencias.
- la_colorada_cliente_pedidos: relación privada entre pedido y cliente/dirección, sin alterar esquema de pedidos.
- la_colorada_reglas_operativas: CRM-001 a CRM-004.

## Seguridad y evolución
RLS activo y sin grants directos a anon/authenticated en las cuatro tablas CRM. Servicio backend de confianza autorizado. No ampliar acceso de cocina/repartidores a CRM. Mantener lecturas y cambios de estado anónimos preexistentes de la central durante piloto; no copiar contactos/notas privadas a pedidos públicos. No guardar datos de clientes en GitHub.
El ChatGPT administrador puede trabajar mediante conector de Supabase ya existente. Pendiente añadir al MCP privado herramientas buscar_cliente, consultar_cliente, guardar_cliente, guardar_direccion y vincular_pedido con roles, auditoría, validación, idempotencia y pruebas; no autorizar Lucho hasta completar OAuth. No se crea otro plugin. No se publica interfaz CRM todavía.
La migración de CRM depende de la migración de reglas MCP versionada en PR #123 (ya aplicada a base real). Revisar orden de merges antes de despliegue.
