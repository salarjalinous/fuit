-- Moderation (S7): a moderator list, a report inbox, actions with an audit trail,
-- account suspension, and the claim/release pair the report-alert Edge Function uses
-- to email new reports. Moderators are added by hand in the SQL editor (docs/setup.md).

-- Suspension. Clients can read their own row (profiles_own_read) but the update grant
-- stays column-limited, so these two columns are written only by mod_act.
alter table public.profiles
  add column suspended_at timestamptz,
  add column suspended_reason text check (suspended_reason is null or char_length(suspended_reason) <= 200);

create table public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.moderators enable row level security;
revoke all on public.moderators from anon, authenticated;

-- Content a moderator took down. A separate table, so owners cannot undo a removal by
-- flipping their own hide_from_activity or visibility columns.
create table public.moderation_removals (
  target_kind text not null check (target_kind in ('capture', 'exhibit')),
  target_id uuid not null,
  report_id uuid references public.content_reports (id) on delete set null,
  removed_at timestamptz not null default now(),
  primary key (target_kind, target_id)
);
alter table public.moderation_removals enable row level security;
revoke all on public.moderation_removals from anon, authenticated;

alter table public.content_reports add column alerted_at timestamptz;
create index content_reports_unalerted_idx on public.content_reports (created_at) where alerted_at is null;

alter table public.moderation_actions drop constraint moderation_actions_action_check;
alter table public.moderation_actions add constraint moderation_actions_action_check
  check (action in ('dismiss', 'remove_content', 'warn', 'suspend', 'unsuspend', 'ban'));

-- Suspended people drop out of Social everywhere social_eligible is checked:
-- require_social, find_user, request_follow, respond_follow, friends_activity.
create or replace function public.social_eligible(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and p.age_band = '18_plus' and p.username is not null
      and p.terms_accepted_at is not null and p.terms_version = public.current_terms_version()
      and p.suspended_at is null
  )
$$;

-- Friends' activity also skips removed captures.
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
      and not exists (select 1 from public.moderation_removals r where r.target_kind = 'capture' and r.target_id = c.id)
      -- Released at New York midnight two days on: at least 24 h, and never on the hour of capture.
      and c.captured_on <= (now() at time zone 'America/New_York')::date - 2
      and c.captured_at <= now() - interval '24 hours'
      and w.display_status = 'on_view' and w.sensitivity = 'none'
      and not v.opted_out
    order by c.captured_on desc, c.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

-- Shared exhibit links stop working for suspended owners and removed exhibits.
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
  join public.profiles p on p.id = e.user_id and p.suspended_at is null
  left join public.exhibit_items i on i.exhibit_id = e.id
  left join public.captures c on c.id = i.capture_id and c.status = 'verified'
  left join public.works w on w.id = c.work_id
    and w.display_status in ('on_view', 'outdoor') and w.sensitivity = 'none'
  left join public.venues v on v.id = w.venue_id and not v.opted_out
  where p_token is not null and length(p_token) = 24
    and e.share_token = p_token and e.visibility = 'link'
    and not exists (select 1 from public.moderation_removals r where r.target_kind = 'exhibit' and r.target_id = e.id)
    and (i.capture_id is null or w.id is not null)
  order by i.position nulls first
$$;

-- Moderator functions -----------------------------------------------------------------
create function public.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moderators m where m.user_id = auth.uid())
$$;

create function public.require_moderator() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_moderator() then
    raise exception 'moderators only' using errcode = 'insufficient_privilege';
  end if;
  return auth.uid();
end;
$$;
revoke all on function public.require_moderator() from public, anon, authenticated;

-- The inbox. Preview is the reported exhibit's title or the work behind a capture, so a
-- moderator can judge without opening another screen. No locations.
create function public.mod_reports(p_status text default 'open')
returns table (
  id uuid,
  created_at timestamptz,
  status text,
  target_kind text,
  target_id uuid,
  reason text,
  details text,
  reporter text,
  target_user text,
  target_suspended boolean,
  preview text,
  removed boolean,
  open_reports_on_target bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_moderator();
  if p_status not in ('open', 'actioned', 'dismissed') then
    raise exception 'unknown status' using errcode = 'invalid_parameter_value';
  end if;
  return query
    select r.id, r.created_at, r.status, r.target_kind, r.target_id, r.reason, r.details,
      rp.username, tp.username, tp.suspended_at is not null,
      case r.target_kind
        when 'exhibit' then (select e.title from public.exhibits e where e.id = r.target_id)
        when 'capture' then (select w.title from public.captures c join public.works w on w.id = c.work_id where c.id = r.target_id)
        else tp.bio
      end,
      exists (select 1 from public.moderation_removals m where m.target_kind = r.target_kind and m.target_id = r.target_id),
      (select count(*) from public.content_reports o where o.target_user_id = r.target_user_id and o.status = 'open')
    from public.content_reports r
    left join public.profiles rp on rp.id = r.reporter_id
    left join public.profiles tp on tp.id = r.target_user_id
    where r.status = p_status
    order by case when p_status = 'open' then r.created_at end asc, r.created_at desc
    limit 200;
end;
$$;

-- One action on one report. remove_content takes the reported capture or exhibit down;
-- suspend also ends the person's follows both ways. Every call leaves an audit row.
create function public.mod_act(p_report uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_moderator(); rep public.content_reports; mod_name text;
begin
  if p_action not in ('dismiss', 'remove_content', 'suspend', 'unsuspend') then
    raise exception 'unknown action' using errcode = 'invalid_parameter_value';
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'note too long' using errcode = 'string_data_right_truncation';
  end if;
  select * into rep from public.content_reports where id = p_report for update;
  if rep.id is null then raise exception 'no such report' using errcode = 'no_data_found'; end if;
  select coalesce(username, me::text) into mod_name from public.profiles where id = me;

  if p_action = 'remove_content' then
    if rep.target_kind = 'user' then
      raise exception 'remove a capture or exhibit, or suspend the person' using errcode = 'invalid_parameter_value';
    end if;
    insert into public.moderation_removals (target_kind, target_id, report_id)
      values (rep.target_kind, rep.target_id, rep.id) on conflict do nothing;
  elsif p_action = 'suspend' then
    if rep.target_user_id is null then raise exception 'no one to suspend' using errcode = 'no_data_found'; end if;
    if rep.target_user_id = me then raise exception 'cannot suspend yourself' using errcode = 'invalid_parameter_value'; end if;
    update public.profiles set suspended_at = now(), suspended_reason = left(nullif(btrim(p_note), ''), 200)
      where id = rep.target_user_id and suspended_at is null;
    delete from public.follows where follower_id = rep.target_user_id or followee_id = rep.target_user_id;
  elsif p_action = 'unsuspend' then
    update public.profiles set suspended_at = null, suspended_reason = null where id = rep.target_user_id;
  end if;

  update public.content_reports
    set status = case p_action when 'dismiss' then 'dismissed' when 'unsuspend' then status else 'actioned' end
    where id = rep.id;
  -- Other open reports on the same capture or exhibit are settled by the same removal.
  if p_action = 'remove_content' then
    update public.content_reports set status = 'actioned'
      where target_kind = rep.target_kind and target_id = rep.target_id and status = 'open';
  end if;
  insert into public.moderation_actions (report_id, target_user_id, action, note, moderator)
    values (rep.id, rep.target_user_id, p_action, nullif(btrim(p_note), ''), mod_name);
end;
$$;

-- Email alerts: the report-alert Edge Function (service role) claims unalerted reports,
-- sends one email, and releases the claim if the send fails.
create function public.claim_report_alerts(p_limit integer default 50)
returns table (id uuid, created_at timestamptz, target_kind text, reason text, details text,
  reporter text, target_user text)
language sql security definer set search_path = '' as $$
  with picked as (
    select r.id from public.content_reports r
    where r.alerted_at is null
    order by r.created_at
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    for update skip locked
  ), marked as (
    update public.content_reports r set alerted_at = now()
    from picked where r.id = picked.id
    returning r.*
  )
  select m.id, m.created_at, m.target_kind, m.reason, m.details, rp.username, tp.username
  from marked m
  left join public.profiles rp on rp.id = m.reporter_id
  left join public.profiles tp on tp.id = m.target_user_id
  order by m.created_at
$$;

create function public.release_report_alerts(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.content_reports set alerted_at = null where id = any (p_ids)
$$;

do $$
declare f text;
begin
  foreach f in array array['is_moderator()', 'mod_reports(text)', 'mod_act(uuid, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['claim_report_alerts(integer)', 'release_report_alerts(uuid[])'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
