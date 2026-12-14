-- Social hardening from the S9 threat review (docs/security/social-threat-model.md).
-- 1. Activity is released at New York midnight, two calendar days on, so the
--    moment an item appears says nothing about the hour of the capture.
--    Outdoor works are left out: their location ties a person to a point.
-- 2. Every lookup and request is counted, so usernames cannot be probed at scale.
-- 3. Declines stick for 30 days and look the same as a pending request.
-- 4. Terms acceptance goes only through accept_terms, at the current version.

-- Terms ---------------------------------------------------------------------------
revoke update (terms_accepted_at) on public.profiles from authenticated;

create function public.current_terms_version() returns text
language sql immutable set search_path = '' as $$ select '2026-12-14'::text $$;

create or replace function public.accept_terms(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  if p_version is distinct from public.current_terms_version() then
    raise exception 'terms version is not current' using errcode = 'check_violation';
  end if;
  update public.profiles set terms_accepted_at = now(), terms_version = p_version where id = auth.uid();
end;
$$;

create or replace function public.social_eligible(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and p.age_band = '18_plus' and p.username is not null
      and p.terms_accepted_at is not null and p.terms_version = public.current_terms_version()
  )
$$;

-- Rate limits ---------------------------------------------------------------------------
create table public.social_rate_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index social_rate_events_idx on public.social_rate_events (user_id, kind, created_at desc);
alter table public.social_rate_events enable row level security;
revoke all on public.social_rate_events from anon, authenticated;

-- Records one attempt and raises once the caller passes either limit.
create function public.bump_rate(p_kind text, p_per_hour integer, p_per_day integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); hour_n int; day_n int;
begin
  if me is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  select count(*) filter (where created_at > now() - interval '1 hour'), count(*)
    into hour_n, day_n
    from public.social_rate_events
    where user_id = me and kind = p_kind and created_at > now() - interval '1 day';
  if (p_per_hour is not null and hour_n >= p_per_hour) or (p_per_day is not null and day_n >= p_per_day) then
    raise exception 'too many % attempts', p_kind using errcode = 'program_limit_exceeded';
  end if;
  insert into public.social_rate_events (user_id, kind) values (me, p_kind);
end;
$$;
revoke all on function public.bump_rate(text, integer, integer) from public, anon, authenticated;

create or replace function public.username_available(p_username text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.bump_rate('username_check', 30, 200);
  return lower(p_username) ~ '^[a-z0-9_]{3,20}$'
    and not exists (select 1 from public.profiles p where p.username = lower(p_username))
    and not exists (select 1 from public.reserved_usernames r where r.name = lower(p_username));
end;
$$;
revoke all on function public.username_available(text) from public, anon;
grant execute on function public.username_available(text) to authenticated;

-- Follows: declines stick for 30 days --------------------------------------------------
alter table public.follows drop constraint follows_status_check;
alter table public.follows add constraint follows_status_check check (status in ('pending', 'accepted', 'declined'));
alter table public.follows add column declined_at timestamptz;

create or replace function public.find_user(p_username text)
returns table (username text, relation text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_social(); them uuid;
begin
  perform public.bump_rate('find_user', 30, 100);
  select p.id into them from public.profiles p where p.username = lower(btrim(p_username));
  if them is null or them = me or not public.social_eligible(them) or public.is_blocked_between(me, them) then
    return;
  end if;
  return query
    select lower(btrim(p_username)),
      coalesce((select case f.status when 'declined' then 'pending' else f.status end
                from public.follows f where f.follower_id = me and f.followee_id = them), 'none');
end;
$$;

-- A declined requester sees "pending" again and nothing changes for 30 days.
create or replace function public.request_follow(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_social(); them uuid; cur public.follows;
begin
  perform public.bump_rate('request_follow', null, 50);
  select p.id into them from public.profiles p where p.username = lower(btrim(p_username));
  if them is null or them = me or not public.social_eligible(them) or public.is_blocked_between(me, them) then
    raise exception 'no such user' using errcode = 'no_data_found';
  end if;
  select * into cur from public.follows where follower_id = me and followee_id = them;
  if cur.status = 'declined' then
    if cur.declined_at > now() - interval '30 days' then return 'pending'; end if;
    update public.follows set status = 'pending', declined_at = null, created_at = now()
      where follower_id = me and followee_id = them;
    return 'pending';
  end if;
  insert into public.follows (follower_id, followee_id) values (me, them) on conflict do nothing;
  return (select status from public.follows where follower_id = me and followee_id = them);
end;
$$;

create or replace function public.respond_follow(p_username text, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_social(); them uuid;
begin
  select p.id into them from public.profiles p where p.username = lower(btrim(p_username));
  if them is null then return; end if;
  if p_accept then
    update public.follows set status = 'accepted', accepted_at = now()
      where follower_id = them and followee_id = me and status = 'pending'
        and public.social_eligible(them) and not public.is_blocked_between(me, them);
  else
    update public.follows set status = 'declined', declined_at = now(), accepted_at = null
      where follower_id = them and followee_id = me and status = 'pending';
  end if;
end;
$$;

-- Declined rows show as "requested" to the requester and not at all to the person who declined.
create or replace function public.my_connections()
returns table (username text, kind text, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.username, 'request', f.created_at from public.follows f join public.profiles p on p.id = f.follower_id
    where f.followee_id = auth.uid() and f.status = 'pending'
  union all
  select p.username, 'follower', f.accepted_at from public.follows f join public.profiles p on p.id = f.follower_id
    where f.followee_id = auth.uid() and f.status = 'accepted'
  union all
  select p.username, case f.status when 'accepted' then 'following' else 'requested' end, f.created_at
    from public.follows f join public.profiles p on p.id = f.followee_id
    where f.follower_id = auth.uid()
  union all
  select p.username, 'blocked', b.created_at from public.blocks b join public.profiles p on p.id = b.blocked_id
    where b.blocker_id = auth.uid()
$$;

-- Activity -------------------------------------------------------------------------------
create or replace function public.friends_activity(p_limit integer default 50)
returns table (
  capture_id uuid,
  username text,
  captured_on date,
  work_id uuid,
  work_title text,
  artist_display text,
  image_url text,
  image_license text,
  venue_name text
)
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_social();
begin
  perform public.bump_rate('friends_activity', 120, 1000);
  return query
    select c.id, p.username, c.captured_on, w.id, w.title, w.artist_display, w.image_url, w.image_license, v.name
    from public.follows f
    join public.profiles p on p.id = f.followee_id
    join public.captures c on c.user_id = f.followee_id
    join public.works w on w.id = c.work_id
    join public.venues v on v.id = c.venue_id
    where f.follower_id = me and f.status = 'accepted'
      and public.social_eligible(f.followee_id)
      and not public.is_blocked_between(me, f.followee_id)
      and c.status = 'verified' and not c.hide_from_activity
      -- Released at New York midnight two days on: at least 24 h, and never on the hour of capture.
      and c.captured_on <= (now() at time zone 'America/New_York')::date - 2
      and c.captured_at <= now() - interval '24 hours'
      and w.display_status = 'on_view' and w.sensitivity = 'none'
      and not v.opted_out
    order by c.captured_on desc, c.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

-- Reports ---------------------------------------------------------------------------------
-- Every attempt counts toward the cap, including unknown targets, and report_user
-- answers the same whether or not the name exists.
create or replace function public.report_content(p_kind text, p_target uuid, p_reason text, p_details text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); owner uuid; rid uuid;
begin
  perform public.bump_rate('report', null, 20);
  if p_target is null then return null; end if;
  owner := case p_kind
    when 'user' then (select id from public.profiles where id = p_target)
    when 'capture' then (select user_id from public.captures where id = p_target)
    when 'exhibit' then (select user_id from public.exhibits where id = p_target)
  end;
  insert into public.content_reports (reporter_id, target_kind, target_id, target_user_id, reason, details)
    values (me, p_kind, p_target, owner, p_reason, nullif(btrim(p_details), ''))
    returning id into rid;
  return rid;
end;
$$;

drop function public.report_user(text, text, text);
create function public.report_user(p_username text, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare them uuid;
begin
  if p_reason not in ('harassment', 'hate', 'sexual', 'spam', 'impersonation', 'stalking', 'other') then
    raise exception 'bad reason' using errcode = 'check_violation';
  end if;
  select id into them from public.profiles where username = lower(btrim(p_username));
  perform public.report_content('user', them, p_reason, p_details);
end;
$$;
revoke all on function public.report_user(text, text, text) from public, anon;
grant execute on function public.report_user(text, text, text) to authenticated;

-- Shared exhibits show a curator name only for adults; text filter is internal only.
create or replace function public.shared_exhibit(p_token text)
returns table (
  title text,
  intro text,
  curator text,
  item_position integer,
  item_note text,
  work_id uuid,
  work_title text,
  artist_display text,
  date_display text,
  image_url text,
  image_license text,
  venue_name text
)
language sql stable security definer set search_path = ''
as $$
  select e.title, e.intro, case when p.age_band = '18_plus' then p.username end, i.position, i.note,
    w.id, w.title, w.artist_display, w.date_display, w.image_url, w.image_license, v.name
  from public.exhibits e
  left join public.profiles p on p.id = e.user_id
  left join public.exhibit_items i on i.exhibit_id = e.id
  left join public.captures c on c.id = i.capture_id and c.status = 'verified'
  left join public.works w on w.id = c.work_id
    and w.display_status in ('on_view', 'outdoor') and w.sensitivity = 'none'
  left join public.venues v on v.id = w.venue_id and not v.opted_out
  where p_token is not null and length(p_token) = 24
    and e.share_token = p_token and e.visibility = 'link'
    and (i.capture_id is null or w.id is not null)
  order by i.position nulls first
$$;

revoke execute on function public.text_is_allowed(text) from authenticated;
-- The filter trigger keeps working without client access to text_is_allowed.
alter function public.enforce_text_filter() security definer;
