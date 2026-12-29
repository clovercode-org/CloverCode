-- Five comments per user per minute, and indexes for that check and mod notifications.
create index if not exists mod_notifications_recipient_idx
  on public.mod_notifications (recipient_id, created_at desc);

create index if not exists project_comments_author_created_at_idx
  on public.project_comments (author_id, created_at desc);

create or replace function public.limit_comment_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Dashboard and server inserts have no user, so they aren't limited.
  if (select auth.uid()) is null then
    return new;
  end if;

  -- Stops simultaneous requests from slipping past the count.
  perform pg_advisory_xact_lock(hashtextextended(new.author_id::text, 0));

  if (select count(*) from public.project_comments
      where author_id = new.author_id
        and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'You''re commenting too fast. Wait a minute and try again.'
      using errcode = 'PT429';
  end if;

  return new;
end;
$$;

create or replace trigger project_comments_rate_limit
  before insert on public.project_comments
  for each row execute function public.limit_comment_rate();
