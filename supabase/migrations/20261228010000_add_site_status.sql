-- Maintenance flag for the status page: everyone reads it, only admins change it.
create table if not exists public.site_status (
  id boolean primary key default true check (id),
  maintenance boolean not null default false,
  message text not null default '' check (char_length(message) <= 300)
);
insert into public.site_status default values on conflict do nothing;

alter table public.site_status enable row level security;
revoke all on public.site_status from anon, authenticated;
grant select on public.site_status to anon, authenticated;
grant update (maintenance, message) on public.site_status to authenticated;

drop policy if exists "Site status is public" on public.site_status;
create policy "Site status is public" on public.site_status
  for select to anon, authenticated using (true);

drop policy if exists "Admins can change site status" on public.site_status;
create policy "Admins can change site status" on public.site_status
  for update to authenticated
  using (exists (select 1 from public.project_moderators
    where user_id = (select auth.uid()) and role = 'admin'))
  with check (exists (select 1 from public.project_moderators
    where user_id = (select auth.uid()) and role = 'admin'));
