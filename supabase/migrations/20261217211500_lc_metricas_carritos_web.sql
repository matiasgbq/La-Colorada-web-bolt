-- Server only. 56 comparison days plus the last 3 days in Buenos Aires.
create function public.lc_metricas_carritos_web()
returns table (dia date, carritos bigint)
language sql stable security invoker set search_path = pg_catalog as $$
  with calendario as (
    select (now() at time zone 'America/Argentina/Buenos_Aires')::date - n as dia
    from generate_series(0, 58) as n
  )
  select c.dia, count(w.id)
  from calendario c
  left join public.lc_pedidos_web w
    on w.dia = c.dia
    -- Single controlled production check documented in #161. Keep the history intact.
    and w.id <> '6db664bf-74ea-440e-a355-9ef30e9597ed'::uuid
  where c.dia >= date '2026-12-17'
  group by c.dia order by c.dia desc;
$$;

revoke all on function public.lc_metricas_carritos_web() from public, anon, authenticated;
grant execute on function public.lc_metricas_carritos_web() to service_role;
