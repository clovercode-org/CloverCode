-- Moderators as well as admins can change the maintenance flag.
drop policy if exists "Admins can change site status" on public.site_status;
drop policy if exists "Staff can change site status" on public.site_status;
create policy "Staff can change site status" on public.site_status
  for update to authenticated
  using ((select public.is_project_moderator()))
  with check ((select public.is_project_moderator()));
