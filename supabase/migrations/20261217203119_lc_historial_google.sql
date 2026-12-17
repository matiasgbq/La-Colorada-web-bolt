-- Google grants are limited to full, read-only web history. No operational membership.
create table public.lc_historial_google_admins (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  activo boolean not null default false
);
alter table public.lc_historial_google_admins enable row level security;
revoke all on public.lc_historial_google_admins from public, anon, authenticated, service_role;
grant select on public.lc_historial_google_admins to service_role;

-- Only the server calls this after validating the bearer with Auth. The address
-- comes from a confirmed Google identity, never a parameter supplied by the UI.
create function public.lc_rol_historial_web(p_usuario uuid, p_google_email text)
returns text language sql stable security invoker set search_path = pg_catalog as $$
  select case
    when p_usuario is null then null
    when exists (select 1 from public.lc_historial_google_admins g
                 where g.activo and g.email = p_google_email) then 'administrador'
    else (select m.rol from public.la_colorada_mcp_members m
          where m.activo and m.user_id = p_usuario)
  end;
$$;
revoke all on function public.lc_rol_historial_web(uuid, text) from public, anon, authenticated;
grant execute on function public.lc_rol_historial_web(uuid, text) to service_role;
