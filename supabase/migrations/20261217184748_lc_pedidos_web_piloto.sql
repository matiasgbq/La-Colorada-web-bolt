-- Pilot inbox only. Nothing here creates an operational order or a kitchen event.
create table public.lc_pedidos_web (
  id uuid primary key,
  creado_en timestamptz not null default now(),
  dia date generated always as ((creado_en at time zone 'America/Argentina/Buenos_Aires')::date) stored,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 100),
  total integer not null check (total > 0),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'whatsapp_recibido', 'sin_mensaje')),
  revision integer not null default 0 check (revision >= 0),
  revisado_por uuid,
  revisado_en timestamptz,
  check ((revision = 0 and estado = 'pendiente' and revisado_por is null and revisado_en is null)
      or (revision > 0 and revisado_por is not null and revisado_en is not null))
);
create unique index lc_web_referencia_diaria on public.lc_pedidos_web (dia, left(id::text, 8));
create index lc_web_recientes on public.lc_pedidos_web (creado_en desc);

alter table public.lc_pedidos_web enable row level security;
revoke all on public.lc_pedidos_web from public, anon, authenticated, service_role;
grant select, insert (id, items, total), update (estado, revision, revisado_por, revisado_en)
  on public.lc_pedidos_web to service_role;

-- Serialize the short insert and bound the size of bursts without storing IPs.
create function public.lc_registrar_carrito_web(p_id uuid, p_items jsonb, p_total integer)
returns void language plpgsql security invoker set search_path = pg_catalog as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('lc_pedidos_web', 0));
  if exists (select 1 from public.lc_pedidos_web where id = p_id) then return; end if;
  if (select count(*) from public.lc_pedidos_web where creado_en > now() - interval '1 minute') >= 120 then
    raise exception 'limite_de_ingreso';
  end if;
  insert into public.lc_pedidos_web(id, items, total) values (p_id, p_items, p_total);
end;
$$;
revoke all on function public.lc_registrar_carrito_web(uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.lc_registrar_carrito_web(uuid,jsonb,integer) to service_role;
