-- Social v1 safety core (app-structure spec section 7, tasks S1 to S3; defaults
-- approved by Salar 2026-12-13). Friends only: a follow needs the other person's
-- approval. Activity shows venue and day, never a time or a point, at least 24 h
-- after the capture, never sensitive works. Blocks hide both ways and end follows.
-- Social needs a declared 18+ age band and accepted terms on both sides.
-- Clients never read these tables directly; every read and write goes through the
-- functions below, which act only as auth.uid().

-- Profile fields for the gate ---------------------------------------------------
alter table public.profiles add column terms_version text;

-- Per-capture "hide from activity" switch (spec section 7).
alter table public.captures add column hide_from_activity boolean not null default false;
-- The existing own-row update policy (captures_own_photo_toggle) covers it.
grant select (hide_from_activity) on public.captures to authenticated;
grant update (hide_from_activity) on public.captures to authenticated;

-- Follows and blocks -------------------------------------------------------------
create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id, status);

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

alter table public.follows enable row level security;
alter table public.blocks enable row level security;
revoke all on public.follows, public.blocks from anon, authenticated;

-- Reports and moderation (S3). Moderators work with the service role (S7 admin view).
create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  target_kind text not null check (target_kind in ('user', 'capture', 'exhibit')),
  target_id uuid not null,
  target_user_id uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('harassment', 'hate', 'sexual', 'spam', 'impersonation', 'stalking', 'other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);
create index content_reports_open_idx on public.content_reports (created_at) where status = 'open';

create table public.moderation_actions (
  id bigint generated always as identity primary key,
  report_id uuid references public.content_reports (id) on delete set null,
  target_user_id uuid references auth.users (id) on delete set null,
  action text not null check (action in ('dismiss', 'remove_content', 'warn', 'suspend', 'ban')),
  note text,
  moderator text not null,
  created_at timestamptz not null default now()
);

alter table public.content_reports enable row level security;
alter table public.moderation_actions enable row level security;
revoke all on public.content_reports, public.moderation_actions from anon, authenticated;

-- Text filter (S3). Terms live in a table so trust and safety can update the list
-- without a migration; matching is on normalized whole words.
create table public.blocked_terms (term text primary key check (term = lower(term)));
alter table public.blocked_terms enable row level security;
revoke all on public.blocked_terms from anon, authenticated;

create function public.text_is_allowed(p_text text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_text is null or not exists (
    select 1 from public.blocked_terms t
    where regexp_replace(lower(p_text), '[^a-z0-9]+', ' ', 'g') ~ ('(^| )' || t.term || '( |$)')
       or regexp_replace(lower(p_text), '[^a-z0-9]+', '', 'g') = t.term
  )
$$;
revoke all on function public.text_is_allowed(text) from public, anon;
grant execute on function public.text_is_allowed(text) to authenticated;

create function public.enforce_text_filter() returns trigger
language plpgsql set search_path = '' as $$
declare col text; val text;
begin
  foreach col in array tg_argv loop
    val := to_jsonb(new) ->> col;
    if not public.text_is_allowed(val) then
      raise exception 'text not allowed' using errcode = 'check_violation', hint = col;
    end if;
  end loop;
  return new;
end;
$$;
create trigger profiles_text_filter before insert or update of username, bio on public.profiles
  for each row execute function public.enforce_text_filter('username', 'bio');
create trigger exhibits_text_filter before insert or update of title, intro on public.exhibits
  for each row execute function public.enforce_text_filter('title', 'intro');
create trigger exhibit_items_text_filter before insert or update of note on public.exhibit_items
  for each row execute function public.enforce_text_filter('note');

-- Helpers ------------------------------------------------------------------------
create function public.social_eligible(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and p.age_band = '18_plus' and p.terms_accepted_at is not null and p.username is not null
  )
$$;
revoke all on function public.social_eligible(uuid) from public, anon, authenticated;

create function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  )
$$;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;

create function public.require_social() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  if not public.social_eligible(me) then
    raise exception 'social needs 18+ and accepted terms' using errcode = 'insufficient_privilege';
  end if;
  return me;
end;
$$;
revoke all on function public.require_social() from public, anon, authenticated;

-- Age band and terms ---------------------------------------------------------------
-- The band comes from Apple's Declared Age Range on device. It can be set once
-- and only lowered afterwards, so a minor cannot flip to 18+ from the app.
create function public.set_age_band(p_band text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cur text; rank_new int; rank_cur int;
begin
  if me is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  if p_band not in ('under_13', '13_17', '18_plus') then raise exception 'bad age band' using errcode = 'check_violation'; end if;
  select age_band into cur from public.profiles where id = me;
  rank_new := array_position(array['under_13', '13_17', '18_plus'], p_band);
  rank_cur := array_position(array['under_13', '13_17', '18_plus'], cur);
  if cur is not null and rank_new > rank_cur then
    raise exception 'age band can only be lowered here; contact support' using errcode = 'insufficient_privilege';
  end if;
  update public.profiles set age_band = p_band where id = me;
  if p_band <> '18_plus' then
    delete from public.follows where follower_id = me or followee_id = me;
  end if;
end;
$$;

create function public.accept_terms(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  if p_version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'bad terms version' using errcode = 'check_violation'; end if;
  update public.profiles set terms_accepted_at = now(), terms_version = p_version where id = auth.uid();
end;
$$;

-- Follows ---------------------------------------------------------------------------
-- Find by exact username only (no prefix search, to slow scraping). Returns nothing
-- for blocked, ineligible or unknown users.
create function public.find_user(p_username text)
returns table (username text, relation text)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_social(); them uuid;
begin
  select p.id into them from public.profiles p where p.username = lower(btrim(p_username));
  if them is null or them = me or not public.social_eligible(them) or public.is_blocked_between(me, them) then
    return;
  end if;
  return query
    select lower(btrim(p_username)),
      coalesce((select f.status from public.follows f where f.follower_id = me and f.followee_id = them), 'none');
end;
$$;

create function public.request_follow(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_social(); them uuid; recent int;
begin
  select p.id into them from public.profiles p where p.username = lower(btrim(p_username));
  if them is null or them = me or not public.social_eligible(them) or public.is_blocked_between(me, them) then
    raise exception 'no such user' using errcode = 'no_data_found';
  end if;
  select count(*) into recent from public.follows where follower_id = me and created_at > now() - interval '1 day';
  if recent >= 50 then raise exception 'too many follow requests today' using errcode = 'program_limit_exceeded'; end if;
  insert into public.follows (follower_id, followee_id) values (me, them) on conflict do nothing;
  return (select status from public.follows where follower_id = me and followee_id = them);
end;
$$;

create function public.respond_follow(p_username text, p_accept boolean) returns void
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
    delete from public.follows where follower_id = them and followee_id = me;
  end if;
end;
$$;

-- Stop following someone, or remove a follower. Works without the social gate so
-- a user can always cut ties.
create function public.end_follow(p_username text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  select p.id into them from public.profiles p where p.username = lower(btrim(p_username));
  delete from public.follows
    where (follower_id = me and followee_id = them) or (follower_id = them and followee_id = me);
end;
$$;

create function public.block_user(p_username text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  select p.id into them from public.profiles p where p.username = lower(btrim(p_username));
  if them is null or them = me then return; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, them) on conflict do nothing;
  delete from public.follows
    where (follower_id = me and followee_id = them) or (follower_id = them and followee_id = me);
end;
$$;

create function public.unblock_user(p_username text) returns void
language sql security definer set search_path = '' as $$
  delete from public.blocks b using public.profiles p
  where b.blocker_id = auth.uid() and b.blocked_id = p.id and p.username = lower(btrim(p_username))
$$;

-- The caller's connections: incoming requests, followers, following, blocked.
create function public.my_connections()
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

-- Activity (S2) ---------------------------------------------------------------------
-- Captures by people the caller follows (accepted), at least 24 h old, venue and
-- calendar day only. Excludes hidden captures, works that are not publicly shown or
-- are sensitive, opted-out venues, blocks either way, and ineligible accounts.
create function public.friends_activity(p_limit integer default 50)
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
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_social();
begin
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
      and c.captured_at <= now() - interval '24 hours'
      and w.display_status in ('on_view', 'outdoor') and w.sensitivity = 'none'
      and not v.opted_out
    order by c.captured_on desc, c.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

-- Reports (S3) -----------------------------------------------------------------------
create function public.report_content(p_kind text, p_target uuid, p_reason text, p_details text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); owner uuid; recent int; rid uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = 'insufficient_privilege'; end if;
  select count(*) into recent from public.content_reports where reporter_id = me and created_at > now() - interval '1 day';
  if recent >= 20 then raise exception 'too many reports today' using errcode = 'program_limit_exceeded'; end if;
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

-- Report by username, for profiles the caller only knows by name.
create function public.report_user(p_username text, p_reason text, p_details text default null) returns uuid
language sql security definer set search_path = '' as $$
  select public.report_content('user', (select id from public.profiles where username = lower(btrim(p_username))), p_reason, p_details)
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'set_age_band(text)', 'accept_terms(text)', 'find_user(text)', 'request_follow(text)',
    'respond_follow(text, boolean)', 'end_follow(text)', 'block_user(text)', 'unblock_user(text)',
    'my_connections()', 'friends_activity(integer)', 'report_content(text, uuid, text, text)',
    'report_user(text, text, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
