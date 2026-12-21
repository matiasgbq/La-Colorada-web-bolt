-- Private, daily aggregates only. Keep the original count RPC available for rollback.
create function public.lc_resumen_carritos_web()
returns table (dia date, carritos bigint, importe bigint, unidades bigint, con_celular bigint)
language sql stable security invoker set search_path = pg_catalog as $$
  with calendario as (
    select (now() at time zone 'America/Argentina/Buenos_Aires')::date - n as dia
    from generate_series(0, 58) as n
  )
  select c.dia, count(w.id), coalesce(sum(w.total), 0),
    coalesce(sum(lineas.cantidad), 0)::bigint, count(w.celular)
  from calendario c
  left join public.lc_pedidos_web w on w.dia = c.dia
    and w.id <> '6db664bf-74ea-440e-a355-9ef30e9597ed'::uuid -- QA #161
  -- Count each cart and its quoted amount once, irrespective of the number of lines.
  left join lateral (
    select sum((item->>'cantidad')::integer) as cantidad
    from jsonb_array_elements(w.items) as item
  ) lineas on true
  where c.dia >= date '2026-12-17'
  group by c.dia order by c.dia desc;
$$;

revoke all on function public.lc_resumen_carritos_web() from public, anon, authenticated;
grant execute on function public.lc_resumen_carritos_web() to service_role;
