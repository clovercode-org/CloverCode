-- The invitation and its membership must share an authority. The browser
-- cannot write project_notifications directly. Never trust a caller's user ID
-- or a V2 notification ID as proof that someone may join a project.
begin;

create or replace function public.invite_project_contributor(p_project uuid, p_recipient uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  invitation uuid;
begin
  if caller is null or p_recipient is null or p_recipient = caller then
    raise exception 'Invalid invitation';
  end if;

  -- Serialize sends, including simultaneous retries from two editor tabs.
  perform 1 from public.projects
    where id = p_project and author_id = caller for no key update;
  if not found then
    raise exception 'Only the project owner can invite contributors';
  end if;
  if (select count(*) from public.profiles
      where id in (caller, p_recipient) and standing not in ('banned', 'suspended')) <> 2 then
    raise exception 'Invitation unavailable for these accounts';
  end if;
  if exists (select 1 from public.project_contributors
             where project_id = p_project and user_id = p_recipient and status = 'accepted') then
    raise exception 'Already a contributor';
  end if;

  select id into invitation from public.project_notifications
    where project_id = p_project and recipient_id = p_recipient and actor_id = caller
      and notification_type = 'contributor_invite' and read_at is null
    order by created_at desc limit 1;
  if invitation is null then
    insert into public.project_notifications (project_id, actor_id, recipient_id, notification_type)
      values (p_project, caller, p_recipient, 'contributor_invite') returning id into invitation;
  end if;
  return invitation;
end;
$$;

create or replace function public.respond_project_invitation(p_invitation uuid, p_accept boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  invitation public.project_notifications%rowtype;
begin
  select * into invitation from public.project_notifications
    where id = p_invitation and recipient_id = caller and notification_type = 'contributor_invite'
      and read_at is null and project_id is not null and actor_id <> caller
    for update;
  if not found or p_accept is null then
    raise exception 'Invitation unavailable or already answered';
  end if;

  if p_accept then
    -- A transfer invalidates the old owner's invitation. Drafts need no
    -- public visibility for their intended recipient to accept.
    perform 1 from public.projects
      where id = invitation.project_id and author_id = invitation.actor_id for share;
    if not found or (select count(*) from public.profiles
        where id in (caller, invitation.actor_id) and standing not in ('banned', 'suspended')) <> 2 then
      raise exception 'Invitation is no longer valid';
    end if;
    insert into public.project_contributors (project_id, user_id, status, responded_at)
      values (invitation.project_id, caller, 'accepted', now())
      on conflict (project_id, user_id) do update
        set status = 'accepted', responded_at = now()
        where project_contributors.status is distinct from 'accepted';
  end if;

  update public.project_notifications set read_at = now() where id = invitation.id;
  return p_accept;
end;
$$;

revoke all on function public.invite_project_contributor(uuid, uuid) from public, anon, authenticated;
revoke all on function public.respond_project_invitation(uuid, boolean) from public, anon, authenticated;
grant execute on function public.invite_project_contributor(uuid, uuid) to authenticated;
grant execute on function public.respond_project_invitation(uuid, boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
