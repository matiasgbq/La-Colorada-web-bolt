-- Server-only extension of the existing daily history. Reuse its CRM and
-- address rules, and only visit days with activity in Argentina.
create function public.lc_historial_carritos_rango(p_desde date, p_hasta date)
returns table (
  id uuid, creado_en timestamptz, items jsonb, total integer, celular text, direccion text,
  fichas integer, entregados integer, fecha_pedido timestamptz, destino_pedido text,
  carritos_previos integer, destino_web text
) language sql stable security invoker set search_path = pg_catalog as $$
  select h.*
  from (
    select distinct w.dia
    from public.lc_pedidos_web w
    where w.dia between p_desde and p_hasta and p_hasta - p_desde between 0 and 365
  ) dias
  cross join lateral public.lc_historial_carritos_web(dias.dia) h
  order by h.creado_en desc, h.id desc;
$$;

revoke all on function public.lc_historial_carritos_rango(date, date) from public, anon, authenticated;
grant execute on function public.lc_historial_carritos_rango(date, date) to service_role;
