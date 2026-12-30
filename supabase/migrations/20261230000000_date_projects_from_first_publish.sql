-- A program's age starts when it is first published, so "recent" and "hot" treat a
-- newly published old draft as new. Unpublishing and republishing does not reset it.
alter table public.projects add column if not exists first_published_at timestamptz;

-- Programs already known to have been published keep their dates. Votes, comments and
-- contest entries show that a now unpublished program was public before.
update public.projects
set first_published_at = created_at
where first_published_at is null
  and (
    is_published
    or vote_count > 0
    or exists (select 1 from public.project_comments c where c.project_id = projects.id)
    or exists (select 1 from public.contest_entries e where e.project_id = projects.id)
  );

create or replace function public.stamp_project_first_publish()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Browsers cannot choose or clear the first publish date.
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.first_published_at := null;
    else
      new.first_published_at := old.first_published_at;
    end if;
  end if;

  if new.is_published and new.first_published_at is null then
    new.first_published_at := now();
    new.created_at := new.first_published_at;
  end if;
  return new;
end;
$$;

-- Triggers run in name order. This one must run after projects_protect_created_at.
create or replace trigger projects_stamp_first_publish
  before insert or update on public.projects
  for each row
  execute function public.stamp_project_first_publish();

notify pgrst, 'reload schema';
