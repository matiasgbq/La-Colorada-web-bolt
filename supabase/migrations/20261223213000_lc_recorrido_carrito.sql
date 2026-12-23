-- Deploy before the Edge Function. No changes to kitchen orders or the CRM.
create table public.lc_recorridos (
  id uuid primary key,
  origen text not null check (origen in ('manual','voice','text','link')),
  inicio timestamptz not null default now(),
  revision timestamptz,
  clic timestamptz
);
create index lc_recorridos_inicio on public.lc_recorridos(inicio);
create table public.lc_recorrido_refs (
  web_id uuid primary key,
  recorrido uuid not null references public.lc_recorridos(id) on delete cascade
);
create index lc_recorrido_refs_id on public.lc_recorrido_refs(recorrido);
alter table public.lc_recorridos enable row level security;
alter table public.lc_recorrido_refs enable row level security;
revoke all on public.lc_recorridos, public.lc_recorrido_refs from public, anon, authenticated;
grant select,insert,update on public.lc_recorridos, public.lc_recorrido_refs to service_role;

create function public.lc_medicion_guardar(p_id uuid,p_origen text,p_etapa text,p_web uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_etapa not in ('start','review','click') or (p_etapa='click') <> (p_web is not null)
    then raise exception 'etapa inválida'; end if;
  -- Requests can arrive out of order. The final button is only available in review.
  insert into public.lc_recorridos as r(id,origen,revision,clic)
  values (p_id,p_origen,case when p_etapa<>'start' then now() end,case when p_etapa='click' then now() end)
  on conflict (id) do update set
    revision=coalesce(r.revision,excluded.revision), clic=coalesce(r.clic,excluded.clic)
  where r.origen=excluded.origen;
  if found and p_web is not null then
    insert into public.lc_recorrido_refs(web_id,recorrido) values(p_web,p_id)
    on conflict (web_id) do nothing;
  end if;
end $$;

create function public.lc_medicion_resumen()
returns table(dia date, origen text, iniciados int, revisados int, clics int, abandonados int,
              registrados int, vinculados int, aceptados int, entregados int)
language sql stable security invoker set search_path = '' as $$
with base as (
  select * from public.lc_recorridos
  where inicio >= (((now() at time zone 'America/Argentina/Buenos_Aires')::date - 58)::timestamp
                  at time zone 'America/Argentina/Buenos_Aires')
), web as (
  select id, creado_en, 'WEB-'||upper(substr(id::text,1,4))||'-'||upper(substr(id::text,5,4)) as ref
  from public.lc_pedidos_web where id <> '6db664bf-74ea-440e-a355-9ef30e9597ed'
), refs as (
  select web.*,count(*) over(partition by ref) as coincidencias from web
), local_refs as (
  select p.id, p.estado, p.created_at, upper(substring(p.notas from '^(WEB-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4})(?:[[:space:]]|$)')) as ref
  from public.la_colorada_pedidos p where p.created_at >= now()-interval '60 days'
), pedidos as (
  select l.*, count(*) over(partition by ref) as coincidencias from local_refs l where ref is not null
), resultados as (
  select f.recorrido, bool_or(w.id is not null) as guardado, bool_or(p.id is not null) as vinculado,
    bool_or(p.estado in ('en_preparacion','listo','salio','entregado') or exists (
      select 1 from public.la_colorada_pedido_eventos e where e.pedido_id=p.id
      and e.estado in ('en_preparacion','listo','salio','entregado'))) as aceptado,
    bool_or(p.estado='entregado') as entregado
  from public.lc_recorrido_refs f join base b on b.id=f.recorrido
  join refs w on w.id=f.web_id and w.creado_en between b.inicio-interval '5 minutes' and b.inicio+interval '7 days'
  left join pedidos p on p.ref=w.ref and w.coincidencias=1 and p.coincidencias=1
    and p.created_at between w.creado_en-interval '5 minutes' and w.creado_en+interval '7 days'
  group by f.recorrido
)
select (b.inicio at time zone 'America/Argentina/Buenos_Aires')::date, b.origen,
  count(*)::int, count(b.revision)::int, count(b.clic)::int,
  count(*) filter(where b.clic is null and b.inicio<=now()-interval '24 hours')::int,
  count(*) filter(where r.guardado)::int, count(*) filter(where r.vinculado)::int,
  count(*) filter(where r.aceptado)::int, count(*) filter(where r.entregado)::int
from base b left join resultados r on b.id=r.recorrido group by 1,2 order by 1 desc,2;
$$;

revoke execute on function public.lc_medicion_guardar(uuid,text,text,uuid), public.lc_medicion_resumen() from public,anon,authenticated;
grant execute on function public.lc_medicion_guardar(uuid,text,text,uuid), public.lc_medicion_resumen() to service_role;
