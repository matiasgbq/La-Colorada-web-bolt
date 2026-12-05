
create table public.la_colorada_clientes (
 id uuid primary key default gen_random_uuid(),
 nombre text not null check (length(trim(nombre)) between 1 and 200),
 tipo text not null default 'sin_clasificar' check (tipo in ('persona','empresa','comercio','oficina','sin_clasificar')),
 contacto text,
 telefono text,
 email text,
 notas_operativas text,
 fuente text not null default 'operador',
 activo boolean not null default true,
 creado_en timestamptz not null default now(),
 actualizado_en timestamptz not null default now()
);
create index la_colorada_clientes_nombre_idx on public.la_colorada_clientes (lower(trim(nombre)));
create table public.la_colorada_cliente_alias (
 id uuid primary key default gen_random_uuid(),
 cliente_id uuid not null references public.la_colorada_clientes(id) on delete restrict,
 alias text not null check (length(trim(alias)) between 1 and 200),
 fuente text not null default 'operador',
 creado_en timestamptz not null default now()
);
create unique index la_colorada_cliente_alias_unique on public.la_colorada_cliente_alias (cliente_id,lower(trim(alias)));
create index la_colorada_cliente_alias_lookup on public.la_colorada_cliente_alias (lower(trim(alias)));
create table public.la_colorada_cliente_direcciones (
 id uuid primary key default gen_random_uuid(),
 cliente_id uuid not null references public.la_colorada_clientes(id) on delete restrict,
 etiqueta text,
 calle text,
 altura text,
 unidad text,
 localidad text,
 partido text,
 provincia text not null default 'Buenos Aires',
 pais text not null default 'Argentina',
 direccion_original text not null check(length(trim(direccion_original)) between 1 and 500),
 referencias_entrega text,
 zona_reparto text,
 latitud double precision check(latitud between -90 and 90),
 longitud double precision check(longitud between -180 and 180),
 estado_verificacion text not null default 'pendiente' check(estado_verificacion in ('pendiente','confirmada_operador','verificada_mapa','descartada')),
 fuente text not null default 'operador',
 evidencia_verificacion text,
 verificada_en timestamptz,
 principal boolean not null default false,
 activo boolean not null default true,
 creado_en timestamptz not null default now(),
 actualizado_en timestamptz not null default now(),
 unique(cliente_id,id),
 check((latitud is null)=(longitud is null)),
 check(estado_verificacion not in ('confirmada_operador','verificada_mapa') or (verificada_en is not null and nullif(trim(evidencia_verificacion),'') is not null and nullif(trim(localidad),'') is not null and nullif(trim(partido),'') is not null))
);
create unique index la_colorada_cliente_direcciones_unique on public.la_colorada_cliente_direcciones(cliente_id,lower(trim(direccion_original)));
create unique index la_colorada_cliente_direcciones_principal on public.la_colorada_cliente_direcciones(cliente_id) where principal and activo;
create index la_colorada_cliente_direcciones_lookup on public.la_colorada_cliente_direcciones(lower(trim(direccion_original)));
create table public.la_colorada_cliente_pedidos (
 pedido_id bigint primary key references public.la_colorada_pedidos(id) on delete restrict,
 cliente_id uuid not null references public.la_colorada_clientes(id) on delete restrict,
 direccion_id uuid,
 fuente text not null default 'operador',
 vinculado_en timestamptz not null default now(),
 foreign key(cliente_id,direccion_id) references public.la_colorada_cliente_direcciones(cliente_id,id) on delete restrict
);
create index la_colorada_cliente_pedidos_cliente_idx on public.la_colorada_cliente_pedidos(cliente_id);
alter table public.la_colorada_clientes enable row level security;
alter table public.la_colorada_cliente_alias enable row level security;
alter table public.la_colorada_cliente_direcciones enable row level security;
alter table public.la_colorada_cliente_pedidos enable row level security;
revoke all on public.la_colorada_clientes,public.la_colorada_cliente_alias,public.la_colorada_cliente_direcciones,public.la_colorada_cliente_pedidos from public,anon,authenticated;
grant select,insert,update on public.la_colorada_clientes,public.la_colorada_cliente_alias,public.la_colorada_cliente_direcciones,public.la_colorada_cliente_pedidos to service_role;
comment on table public.la_colorada_clientes is 'CRM privado de La Colorada. No exponer a cocina ni repartidores por acceso anónimo.';
comment on table public.la_colorada_cliente_pedidos is 'Vínculo privado al historial de pedidos existente. No altera los pedidos ni copia datos privados al historial público.';
insert into public.la_colorada_reglas_operativas(codigo,instruccion) values
 ('CRM-001','Al recibir clientes de La Colorada, buscar primero por nombre, alias, teléfono y dirección en el CRM privado. Si hay más de una coincidencia, resolver antes de crear o vincular; no fusionar automáticamente.'),
 ('CRM-002','Guardar solo información comercial y operativa aportada o verificada. Una dirección nueva o dudosa queda pendiente; verificar proximidad al local, localidad y partido antes de usarla para entrega. No inventar contactos ni coordenadas.'),
 ('CRM-003','Vincular pedidos existentes o nuevos al cliente solo cuando la identidad sea inequívoca. El historial de pedidos permanece en la Central; el CRM guarda el vínculo. No copiar notas privadas ni datos de contacto a la vista anónima.'),
 ('CRM-004','Conservar accesos anónimos existentes de cocina y repartidores, incluidos estados. CRM y conector MCP permanecen separados y requieren autorización; jamás ampliar permisos anónimos al CRM.')
on conflict(codigo) do nothing;
