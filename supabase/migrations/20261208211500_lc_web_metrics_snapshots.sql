-- Isolated private aggregate reports; no change to orders, catalog, auth or existing policies.
create table if not exists public.lc_web_metrics_snapshots (
  as_of date primary key,
  report jsonb not null check (jsonb_typeof(report) = 'object'),
  partial boolean not null default true,
  synced_at timestamptz not null default now()
);
alter table public.lc_web_metrics_snapshots enable row level security;
revoke all on public.lc_web_metrics_snapshots from public, anon, authenticated;
grant select, insert, update on public.lc_web_metrics_snapshots to service_role;
