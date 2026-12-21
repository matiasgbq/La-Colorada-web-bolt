-- One temporary capability per order. Only the staff session can rotate it.
create table public.lc_delivery_links (
  pedido_id bigint primary key references public.la_colorada_pedidos(id) on delete cascade,
  digest bytea unique not null,
  expires_at timestamptz not null,
  issued_by uuid not null
);
alter table public.lc_delivery_links enable row level security;
revoke all on public.lc_delivery_links from public, anon, authenticated;

create function public.lc_delivery_issue(p_id bigint) returns text
language plpgsql security definer set search_path = pg_catalog as $$
declare
  secret text := gen_random_uuid()::text || gen_random_uuid()::text;
  staff uuid := auth.uid();
  verified text;
begin
  select lower(email) into verified from auth.users
    where id=staff and email_confirmed_at is not null and raw_app_meta_data->>'provider'='google';
  if staff is null or coalesce(public.lc_rol_historial_web(staff,verified),'') not in ('operador','administrador')
    then raise exception 'Sin permiso' using errcode='42501'; end if;
  perform 1 from public.la_colorada_pedidos where id=p_id and estado in ('listo','salio')
    and btrim(direccion)<>'' and btrim(direccion) !~* '^(retira|retiro|mostrador)\M' for update;
  if not found then raise exception 'Pedido no disponible'; end if;
  insert into public.lc_delivery_links values
    (p_id,sha256(convert_to(secret,'UTF8')),now()+interval '4 hours',staff)
  on conflict (pedido_id) do update set digest=excluded.digest, expires_at=excluded.expires_at,
    issued_by=excluded.issued_by;
  return secret;
end $$;
revoke all on function public.lc_delivery_issue(bigint) from public, anon;
grant execute on function public.lc_delivery_issue(bigint) to authenticated;

create function public.lc_delivery(p_key text,p_next text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog as $$
declare
  o public.la_colorada_pedidos%rowtype;
  h bytea := sha256(convert_to(p_key,'UTF8'));
  phone text;
begin
  select p.* into o from public.la_colorada_pedidos p join public.lc_delivery_links d on d.pedido_id=p.id
    where d.digest=h and d.expires_at>now() and p.estado in ('listo','salio')
    and btrim(p.direccion)<>'' and btrim(p.direccion) !~* '^(retira|retiro|mostrador)\M'
    for update of p;
  if not found or not exists(select from public.lc_delivery_links where pedido_id=o.id
    and digest=h and expires_at>clock_timestamp()) then return null; end if;
  if p_next is not null and p_next<>o.estado then
    if not ((o.estado='listo' and p_next='salio') or (o.estado='salio' and p_next='entregado'))
      then raise exception 'Transición inválida'; end if;
    update public.la_colorada_pedidos set estado=p_next,updated_at=now() where id=o.id;
    insert into public.la_colorada_pedido_eventos(pedido_id,estado,actor) values(o.id,p_next,'Delivery');
    o.estado:=p_next;
    if p_next='entregado' then return jsonb_build_object('estado',p_next,'id',o.id); end if;
  end if;
  select c.telefono into phone from public.la_colorada_cliente_pedidos cp
    join public.la_colorada_clientes c on c.id=cp.cliente_id where cp.pedido_id=o.id and c.activo;
  return jsonb_build_object('id',o.id,'cliente',o.cliente,'telefono',phone,'direccion',o.direccion,
    'estado',o.estado,'horario',o.horario_entrega,'total',o.total,'pago',o.forma_pago,'notas',o.notas,
    'items',(select jsonb_agg(jsonb_build_object('cantidad',cantidad,'descripcion',descripcion,'notas',notas) order by id)
      from public.la_colorada_pedido_items where pedido_id=o.id));
end $$;
revoke all on function public.lc_delivery(text,text) from public;
grant execute on function public.lc_delivery(text,text) to anon,authenticated;

-- Invalidate even on manual closure, cancellation or a reassignment.
create function public.lc_delivery_clear() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
  if new.estado not in ('listo','salio') or (old.estado='salio' and new.estado='listo')
    or old.direccion is distinct from new.direccion or old.cliente is distinct from new.cliente then
    delete from public.lc_delivery_links where pedido_id=new.id;
  end if;
  return new;
end $$;
create trigger lc_delivery_close after update on public.la_colorada_pedidos
  for each row execute function public.lc_delivery_clear();
