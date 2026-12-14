-- Capture hardening after the C8 security review (docs/specs/capture.md).
--   * record_capture serializes per user (advisory lock) and re-checks the hourly cap.
--   * Geofence allowance for poor accuracy is capped at 100 m; indoor mode only
--     considers a venue the fix is actually near.
--   * Sessions report when they were opened, so the shutter time must fall inside them;
--     session creation is rate limited.
--   * Daily purge also drops old sessions and unlinks challenge evidence from the
--     capture (and so the user) after 30 days, matching the location retention rule.

drop function public.consume_capture_session(uuid, uuid);
create function public.consume_capture_session(p_session_id uuid, p_user_id uuid)
returns table (state text, opened_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare s public.capture_sessions;
begin
  select * into s from public.capture_sessions
    where id = p_session_id and user_id = p_user_id for update;
  if not found then return query select 'missing'::text, null::timestamptz; return; end if;
  if s.used_at is not null then return query select 'used'::text, s.created_at; return; end if;
  if s.expires_at < now() then return query select 'expired'::text, s.created_at; return; end if;
  update public.capture_sessions set used_at = now() where id = p_session_id;
  return query select 'ok'::text, s.created_at;
end;
$$;

create or replace function public.start_capture_session(p_user_id uuid)
returns table (session_id uuid, nonce text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if (select count(*) from public.capture_sessions s
      where s.user_id = p_user_id and s.created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return query
    insert into public.capture_sessions (user_id) values (p_user_id)
    returning capture_sessions.id, capture_sessions.nonce, capture_sessions.expires_at;
end;
$$;

create or replace function public.capture_candidates(lat double precision, lng double precision, accuracy_m double precision)
returns table (
  work_id uuid,
  venue_id uuid,
  venue_name text,
  photo_policy public.photo_policy,
  sensitivity public.sensitivity,
  display_status public.display_status,
  distance_m double precision,
  radius_m double precision
)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select
      extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography as pt,
      least(greatest(coalesce(accuracy_m, 1000), 1), 1000) as acc
    where lat between -90 and 90 and lng between -180 and 180
  ),
  nearest_venue as (
    select v.id from public.venues v, q
    where q.acc > 100 and not v.opted_out
      and extensions.st_dwithin(v.location, q.pt, v.geofence_m + 100)
    order by extensions.st_distance(v.location, q.pt)
    limit 1
  )
  select
    w.id, w.venue_id, coalesce(v.name, w.title), coalesce(v.photo_policy, 'unknown'),
    w.sensitivity, w.display_status,
    extensions.st_distance(w.location, q.pt),
    coalesce(v.geofence_m, 60)::double precision
  from q
  join public.works w on (
    extensions.st_dwithin(w.location, q.pt, 3000)
  )
  left join public.venues v on v.id = w.venue_id
  where w.display_status in ('on_view', 'outdoor')
    and (v.id is null or not v.opted_out)
    and (
      extensions.st_distance(w.location, q.pt) <= coalesce(v.geofence_m, 60) + least(2 * q.acc, 100)
      or w.venue_id in (select id from nearest_venue)
    )
  order by 7, w.id
  limit 5000
$$;

create or replace function public.capture_behavior(p_user_id uuid, p_image_sha256 text)
returns table (
  captures_last_hour integer,
  captures_last_10_min integer,
  last_captured_at timestamptz,
  last_lat double precision,
  last_lng double precision,
  account_created_at timestamptz,
  image_seen boolean
)
language sql stable security definer set search_path = ''
as $$
  select
    (select count(*)::int from public.captures c where c.user_id = p_user_id and c.received_at > now() - interval '1 hour'),
    (select count(*)::int from public.captures c where c.user_id = p_user_id and c.received_at > now() - interval '10 minutes'),
    last.captured_at,
    extensions.st_y(last.location::extensions.geometry),
    extensions.st_x(last.location::extensions.geometry),
    (select u.created_at from auth.users u where u.id = p_user_id),
    exists (select 1 from public.captures c where c.image_sha256 = p_image_sha256)
  from (select 1) one
  left join lateral (
    select c.captured_at, l.location
    from public.captures c join public.capture_location l on l.capture_id = c.id
    where c.user_id = p_user_id
    order by c.received_at desc
    limit 1
  ) last on true
$$;

drop function public.record_capture(uuid, uuid, uuid, uuid, timestamptz, public.capture_status, real, text[], jsonb, text, text, boolean, double precision, double precision, real, text);
create function public.record_capture(
  p_user_id uuid,
  p_work_id uuid,
  p_venue_id uuid,
  p_session_id uuid,
  p_captured_at timestamptz,
  p_status public.capture_status,
  p_score real,
  p_reasons text[],
  p_signals jsonb,
  p_image_sha256 text,
  p_model text,
  p_flash_fired boolean,
  p_lat double precision,
  p_lng double precision,
  p_accuracy_m real,
  p_photo_path text
)
returns table (capture_id uuid, captured_on date, points integer, repeat boolean, status public.capture_status)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_on date := (p_captured_at at time zone 'America/New_York')::date;
  w record;
  v_repeat boolean := false;
  v_prior int;
  v_mult int;
  v_points int := 0;
  v_cell text;
  v_work_venue uuid;
begin
  -- One capture at a time per user, so first-capture and venue bonuses and the
  -- hourly cap cannot be raced with parallel uploads.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  if p_status <> 'rejected' and (
    select count(*) from public.captures c where c.user_id = p_user_id and c.received_at > now() - interval '1 hour'
  ) >= 60 then
    p_status := 'rejected';
    p_reasons := array['rate_limited'];
    p_photo_path := null;
  end if;

  if p_work_id is not null then
    select wk.id, wk.sensitivity, wk.display_status, wk.venue_id, vn.photo_policy,
           extensions.st_y(wk.location::extensions.geometry) as lat,
           extensions.st_x(wk.location::extensions.geometry) as lng
      into w
      from public.works wk left join public.venues vn on vn.id = wk.venue_id
      where wk.id = p_work_id;
    v_work_venue := w.venue_id;
    select exists (
      select 1 from public.captures c
      where c.user_id = p_user_id and c.work_id = p_work_id and c.status = 'verified'
    ) into v_repeat;
  end if;

  insert into public.captures (
    id, user_id, work_id, venue_id, session_id, captured_at, captured_on, status, score,
    reasons, signals, image_sha256, model, flash_fired, photo_path
  ) values (
    v_id, p_user_id, p_work_id, coalesce(p_venue_id, v_work_venue), p_session_id, p_captured_at,
    v_on, p_status, p_score, coalesce(p_reasons, '{}'), coalesce(p_signals, '{}'), p_image_sha256,
    p_model, coalesce(p_flash_fired, false), p_photo_path
  );

  if p_lat is not null and p_lng is not null then
    insert into public.capture_location (capture_id, location, accuracy_m, purge_after)
    values (
      v_id,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      coalesce(p_accuracy_m, 0),
      p_captured_at + interval '30 days'
    );
  end if;

  if p_status = 'verified' and p_work_id is not null then
    v_cell := coalesce(w.venue_id::text, format('%s,%s', round(w.lat::numeric, 3), round(w.lng::numeric, 3)));
    insert into public.provenance_events (work_id, capture_id, kind, observed_status, cell, confidence)
    values (p_work_id, v_id, 'corroborate', w.display_status, v_cell, p_score);

    if not v_repeat
       and w.sensitivity = 'none'
       and not coalesce(p_flash_fired, false)
       and coalesce(w.photo_policy, 'unknown') <> 'prohibited' then
      select count(distinct c.user_id) into v_prior
        from public.captures c
        where c.work_id = p_work_id and c.status = 'verified' and c.user_id <> p_user_id;
      v_mult := case when v_prior < 5 then 3 when v_prior < 25 then 2 else 1 end;
      insert into public.points_ledger (user_id, capture_id, rule, points)
        values (p_user_id, v_id, format('first_capture_x%s', v_mult), 10 * v_mult);
      v_points := 10 * v_mult;

      if w.venue_id is not null and not exists (
        select 1 from public.captures c
        where c.user_id = p_user_id and c.venue_id = w.venue_id and c.status = 'verified' and c.id <> v_id
      ) then
        insert into public.points_ledger (user_id, capture_id, rule, points)
          values (p_user_id, v_id, 'new_venue', 20);
        v_points := v_points + 20;
      end if;
    end if;
  elsif p_status = 'pending' then
    insert into public.review_queue (kind, capture_id, work_id, payload)
    values ('pending_capture', v_id, p_work_id, jsonb_build_object('score', p_score, 'reasons', p_reasons));
  end if;

  if p_work_id is not null and 'not_here' = any (coalesce(p_reasons, '{}')) then
    insert into public.provenance_events (work_id, capture_id, kind, observed_status, cell, confidence)
    values (
      p_work_id, v_id, 'challenge', null,
      format('%s,%s', round(p_lat::numeric, 3), round(p_lng::numeric, 3)), p_score
    );
  end if;

  return query select v_id, v_on, v_points, v_repeat, p_status;
end;
$$;

create or replace function public.purge_capture_locations()
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare n integer;
begin
  delete from public.capture_location where purge_after < now();
  get diagnostics n = row_count;
  update public.provenance_events set capture_id = null
    where kind = 'challenge' and capture_id is not null and created_at < now() - interval '30 days';
  delete from public.capture_sessions where created_at < now() - interval '1 day';
  return n;
end;
$$;

do $$
begin
  revoke all on function public.consume_capture_session(uuid, uuid) from public, anon, authenticated;
  revoke all on function public.start_capture_session(uuid) from public, anon, authenticated;
  revoke all on function public.purge_capture_locations() from public, anon, authenticated;
  revoke all on function public.record_capture(uuid, uuid, uuid, uuid, timestamptz, public.capture_status, real, text[], jsonb, text, text, boolean, double precision, double precision, real, text) from public, anon, authenticated;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.consume_capture_session(uuid, uuid) to service_role;
    grant execute on function public.record_capture(uuid, uuid, uuid, uuid, timestamptz, public.capture_status, real, text[], jsonb, text, text, boolean, double precision, double precision, real, text) to service_role;
  end if;
end $$;
