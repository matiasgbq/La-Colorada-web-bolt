-- Independent, append-only click history. No operational, kitchen or CRM writes.
create table public.lc_pedidos_web (
  id uuid primary key,
  creado_en timestamptz not null default now(),
  dia date generated always as ((creado_en at time zone 'America/Argentina/Buenos_Aires')::date) stored,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 100),
  total integer not null check (total > 0),
  celular text check (celular ~ '^[123][0-9]{9}$'),
  direccion text check (celular is not null and length(direccion) between 1 and 180 or direccion is null)
);
create unique index lc_web_referencia_diaria on public.lc_pedidos_web (dia, left(id::text, 8));
create index lc_web_recientes on public.lc_pedidos_web (creado_en desc);
create index lc_web_por_celular on public.lc_pedidos_web (celular, creado_en desc) where celular is not null;

alter table public.lc_pedidos_web enable row level security;
revoke all on public.lc_pedidos_web from public, anon, authenticated, service_role;
grant select, insert (id, items, total, celular, direccion) on public.lc_pedidos_web to service_role;

-- Common Argentine formats. No area-code guessing or partial-number matches.
create function public.lc_celular_ar(valor text) returns text
language plpgsql immutable strict security invoker set search_path = pg_catalog as $$
declare n text;
begin
  if length(valor) > 40 or btrim(valor) !~ '^[+]?[0-9 ().-]+$' then return null; end if;
  n := regexp_replace(valor, '[^0-9]', '', 'g');
  if btrim(valor) like '+%' or n like '00%' then
    if n !~ '^(00)?54' then return null; end if;
  end if;
  n := regexp_replace(n, '^(00)?549?', '');
  n := regexp_replace(n, '^0', '');
  if length(n) = 12 then
    n := regexp_replace(n, '^(11|[23][0-9]{2,3})15', '\1');
  end if;
  if n ~ '^(11|[23][0-9])[0-9]{8}$' then return n; end if;
  return null;
end;
$$;

-- No lookup or identity-dependent response on the anonymous ingestion path.
create function public.lc_registrar_carrito_web(
  p_id uuid, p_items jsonb, p_total integer, p_celular text, p_direccion text
) returns void language plpgsql security invoker set search_path = pg_catalog as $$
declare numero text := public.lc_celular_ar(p_celular);
begin
  perform pg_advisory_xact_lock(hashtextextended('lc_pedidos_web', 0));
  if exists (select 1 from public.lc_pedidos_web where id = p_id) then return; end if;
  if (select count(*) from public.lc_pedidos_web where creado_en > now() - interval '1 minute') >= 120 then
    raise exception 'limite_de_ingreso';
  end if;
  insert into public.lc_pedidos_web(id, items, total, celular, direccion)
  values (p_id, p_items, p_total, numero, case when numero is not null then nullif(btrim(p_direccion), '') end);
end;
$$;

-- Computed on private reads, never from names or free text. A web click is not a sale.
-- CRM tables are supplied by the existing private CRM migration (#125).
create function public.lc_historial_carritos_web(p_dia date)
returns table (
  id uuid, creado_en timestamptz, items jsonb, total integer, celular text, direccion text,
  fichas integer, entregados integer, fecha_pedido timestamptz, destino_pedido text,
  carritos_previos integer, destino_web text
) language plpgsql stable security invoker set search_path = pg_catalog as $$
begin
  return query
  with dia_web as materialized (
    select w.* from public.lc_pedidos_web w where w.dia = p_dia
  ), contactos as materialized (
    select c.id, public.lc_celular_ar(c.telefono) as numero
    from public.la_colorada_clientes c where c.activo and c.telefono is not null
  ), coincidencias as (
    select c.numero, count(*)::integer as cantidad, (array_agg(c.id))[1] as cliente_id
    from contactos c where c.numero in (select w.celular from dia_web w)
    group by c.numero
  )
  select w.id, w.creado_en, w.items, w.total, w.celular, w.direccion,
    case when w.celular is not null then coalesce(c.cantidad, 0) end,
    case when c.cantidad = 1 then coalesce(ultimo.cantidad, 0) end,
    ultimo.fecha, ultimo.destino, coalesce(anterior.cantidad, 0), anterior.direccion
  from dia_web w
  left join coincidencias c on c.numero = w.celular
  left join lateral (
    select count(*) over ()::integer as cantidad, p.created_at::timestamptz as fecha,
      coalesce(nullif(btrim(p.direccion), ''), d.direccion_original)::text as destino
    from public.la_colorada_cliente_pedidos vinculo
    join public.la_colorada_pedidos p on p.id = vinculo.pedido_id
    left join public.la_colorada_cliente_direcciones d on d.id = vinculo.direccion_id
      and d.cliente_id = vinculo.cliente_id and d.activo
      and d.estado_verificacion in ('confirmada_operador','verificada_mapa')
    where c.cantidad = 1 and vinculo.cliente_id = c.cliente_id
      and p.estado = 'entregado' and p.created_at < w.creado_en
    order by p.created_at desc, p.id desc limit 1
  ) ultimo on true
  left join lateral (
    select count(*) over ()::integer as cantidad, a.direccion
    from public.lc_pedidos_web a
    where a.celular = w.celular and a.creado_en < w.creado_en and coalesce(c.cantidad, 0) <= 1
    order by a.creado_en desc, a.id desc limit 1
  ) anterior on true
  order by w.creado_en desc, w.id desc;
end;
$$;

revoke all on function public.lc_celular_ar(text),
  public.lc_registrar_carrito_web(uuid,jsonb,integer,text,text),
  public.lc_historial_carritos_web(date) from public, anon, authenticated;
grant execute on function public.lc_celular_ar(text),
  public.lc_registrar_carrito_web(uuid,jsonb,integer,text,text),
  public.lc_historial_carritos_web(date) to service_role;
