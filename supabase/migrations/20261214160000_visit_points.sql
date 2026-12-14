-- Points for the visit, not for each work (decided by Salar 2026-12-14).
--
-- Scoring every piece rewarded photographing every wall label. Now a "place" is a venue, or
-- the work itself for an outdoor work with no venue, and a "visit" is one place on one NYC
-- calendar day (captures.captured_on):
--   * the first scoring capture of a visit earns 20 points (rule `visit`);
--   * the next four earn 5 each (rule `visit_capture`), so at most 5 captures and 40 points
--     per place per day; later captures still save and can go into exhibits;
--   * a work already captured that day earns nothing again and does not use up a slot;
--   * a return visit on another day scores again.
-- Unchanged: no points for sensitive or needs_review works, flash, no-photo venues, pending
-- captures until confirmed. Rarity no longer multiplies points; it moves to collections.
-- The ledger is append-only: rows written under the old rules stay as they were.

-- Awards the points for one capture that has just become verified. Called by record_capture
-- and confirm_capture, which hold the per-user advisory lock. Returns the points awarded and
-- how many captures at this place on this day have scored, this one included.
create function public.award_visit_points(p_capture_id uuid)
returns table (points integer, place_scored integer)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c record;
  w record;
  v_place text;
  v_scored integer;
  v_points integer := 0;
begin
  select cp.id, cp.user_id, cp.work_id, cp.captured_on, cp.flash_fired into c
    from public.captures cp where cp.id = p_capture_id and cp.status = 'verified';
  if not found or c.work_id is null then
    return query select 0, 0;
    return;
  end if;
  select wk.id, wk.venue_id, wk.sensitivity, vn.photo_policy into w
    from public.works wk left join public.venues vn on vn.id = wk.venue_id
    where wk.id = c.work_id;
  v_place := coalesce(w.venue_id::text, 'work:' || w.id::text);

  -- Captures at this place today that already scored.
  select count(*)::int into v_scored
    from public.points_ledger pl
    join public.captures x on x.id = pl.capture_id
    join public.works xw on xw.id = x.work_id
    where pl.user_id = c.user_id
      and pl.rule in ('visit', 'visit_capture')
      and x.captured_on = c.captured_on
      and coalesce(xw.venue_id::text, 'work:' || xw.id::text) = v_place;

  if w.sensitivity = 'none'
     and not coalesce(c.flash_fired, false)
     and coalesce(w.photo_policy, 'unknown') <> 'prohibited'
     and v_scored < 5
     and not exists (
       select 1 from public.captures x
       where x.user_id = c.user_id and x.work_id = c.work_id and x.captured_on = c.captured_on
         and x.status = 'verified' and x.id <> c.id
     ) then
    v_points := case when v_scored = 0 then 20 else 5 end;
    insert into public.points_ledger (user_id, capture_id, rule, points)
      values (c.user_id, c.id, case when v_scored = 0 then 'visit' else 'visit_capture' end, v_points);
    v_scored := v_scored + 1;
  end if;
  return query select v_points, v_scored;
end;
$$;

-- record_capture gains `place_scored` in its result, so its signature changes.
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
returns table (
  capture_id uuid, captured_on date, points integer, repeat boolean, status public.capture_status, place_scored integer
)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_on date := (p_captured_at at time zone 'America/New_York')::date;
  w record;
  v_repeat boolean := false;
  v_points int := 0;
  v_scored int := 0;
  v_cell text;
  v_work_venue uuid;
begin
  -- One capture at a time per user, so visit points and the hourly cap cannot be raced
  -- with parallel uploads.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  if p_status <> 'rejected' and (
    select count(*) from public.captures c where c.user_id = p_user_id and c.received_at > now() - interval '1 hour'
  ) >= 60 then
    p_status := 'rejected';
    p_reasons := array['rate_limited'];
    p_photo_path := null;
  end if;

  if p_work_id is not null then
    select wk.id, wk.sensitivity, wk.display_status, wk.venue_id,
           extensions.st_y(wk.location::extensions.geometry) as lat,
           extensions.st_x(wk.location::extensions.geometry) as lng
      into w
      from public.works wk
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
    select a.points, a.place_scored into v_points, v_scored from public.award_visit_points(v_id) a;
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

  return query select v_id, v_on, v_points, v_repeat, p_status, v_scored;
end;
$$;

-- A reviewer's yes on a pending capture. Same as before, with points from the visit rules.
create or replace function public.confirm_capture(p_capture_id uuid)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c record;
  w record;
  v_points int;
begin
  select cp.id, cp.user_id, cp.work_id, cp.score into c
    from public.captures cp where cp.id = p_capture_id and cp.status = 'pending' and cp.work_id is not null;
  if not found then
    raise exception 'capture % is not pending with a work', p_capture_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(c.user_id::text, 0));

  select wk.id, wk.display_status, wk.venue_id,
         extensions.st_y(wk.location::extensions.geometry) as lat,
         extensions.st_x(wk.location::extensions.geometry) as lng
    into w
    from public.works wk
    where wk.id = c.work_id;
  if w.display_status not in ('on_view', 'outdoor') then
    raise exception 'work % is not on public view', c.work_id;
  end if;

  update public.captures set status = 'verified' where id = c.id;
  update public.review_queue set status = 'resolved'
    where capture_id = c.id and kind = 'pending_capture' and status = 'open';

  -- A person confirmed it, so the evidence counts at least at the verified threshold.
  insert into public.provenance_events (work_id, capture_id, kind, observed_status, cell, confidence)
  values (c.work_id, c.id, 'corroborate', w.display_status,
          coalesce(w.venue_id::text, format('%s,%s', round(w.lat::numeric, 3), round(w.lng::numeric, 3))),
          greatest(c.score, 0.8));

  select a.points into v_points from public.award_visit_points(c.id) a;
  return v_points;
end;
$$;

do $$
begin
  revoke all on function public.award_visit_points(uuid) from public, anon, authenticated;
  revoke all on function public.record_capture(uuid, uuid, uuid, uuid, timestamptz, public.capture_status, real, text[], jsonb, text, text, boolean, double precision, double precision, real, text) from public, anon, authenticated;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.award_visit_points(uuid) to service_role;
    grant execute on function public.record_capture(uuid, uuid, uuid, uuid, timestamptz, public.capture_status, real, text[], jsonb, text, text, boolean, double precision, double precision, real, text) to service_role;
  end if;
end $$;
