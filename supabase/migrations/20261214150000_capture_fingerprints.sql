-- Works not in the catalog (decided by Salar 2026-12-14: "Keep a fingerprint, verify later").
--
-- A capture rejected only because no catalog work matched keeps its image fingerprint (the
-- CLIP embedding, never the photo) when it was taken at a known venue. If a work at that venue
-- is added and embedded later, late_match_fingerprints() moves the capture to pending with the
-- work and sends it to the review queue; confirm_capture() verifies it and awards its points
-- under the same rules as record_capture. Nothing here puts anything on the map: only catalog
-- works, added by curators from open sources, are ever shown.
--
-- Retention: a fingerprint is deleted a year after the capture if nothing matched, and with
-- the capture (account deletion cascades). No coordinates are stored: the venue id is already
-- on the capture.

create table public.capture_fingerprints (
  capture_id uuid primary key references public.captures (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  model text not null,
  embedding extensions.vector(512) not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 year',
  matched_work_id uuid references public.works (id) on delete set null,
  matched_similarity real,
  matched_at timestamptz
);
create index capture_fingerprints_open_idx on public.capture_fingerprints (venue_id, model)
  where matched_at is null;

alter table public.capture_fingerprints enable row level security;
revoke all on public.capture_fingerprints from anon, authenticated;

-- Called by verify-capture after record_capture. Keeps the fingerprint only for a capture that
-- the database itself records as rejected for `unrecognized` alone, at a venue.
create function public.save_capture_fingerprint(p_capture_id uuid, p_embedding extensions.vector(512), p_model text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare n integer;
begin
  insert into public.capture_fingerprints (capture_id, venue_id, model, embedding, expires_at)
  select c.id, c.venue_id, p_model, p_embedding, c.captured_at + interval '1 year'
    from public.captures c
    where c.id = p_capture_id
      and c.status = 'rejected'
      and c.reasons = array['unrecognized']
      and c.venue_id is not null
  on conflict (capture_id) do nothing;
  get diagnostics n = row_count;
  return n = 1;
end;
$$;

-- Run after the catalog is embedded (the Embed catalog workflow). Matches each open
-- fingerprint against public works at the same venue embedded with the same model. A match
-- at or above p_min_similarity moves the capture to pending (reason `late_match`) for review.
-- Expired fingerprints are deleted on the way. Returns how many captures it moved.
create function public.late_match_fingerprints(p_min_similarity real default 0.8)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m record;
  n integer := 0;
begin
  delete from public.capture_fingerprints where matched_at is null and expires_at < now();

  for m in
    select distinct on (f.capture_id)
      f.capture_id, w.id as work_id, (1 - (f.embedding operator(extensions.<=>) e.embedding))::real as similarity
    from public.capture_fingerprints f
    join public.captures c on c.id = f.capture_id
    join public.works w on w.venue_id = f.venue_id and w.display_status in ('on_view', 'outdoor')
    join public.venues v on v.id = w.venue_id and not v.opted_out
    join public.work_embeddings e on e.work_id = w.id and e.model = f.model
    where f.matched_at is null
      and c.status = 'rejected'
      and c.reasons = array['unrecognized']
    order by f.capture_id, f.embedding operator(extensions.<=>) e.embedding
  loop
    continue when m.similarity < p_min_similarity;
    update public.capture_fingerprints
      set matched_work_id = m.work_id, matched_similarity = m.similarity, matched_at = now()
      where capture_id = m.capture_id;
    update public.captures
      set status = 'pending', work_id = m.work_id, reasons = array['late_match']
      where id = m.capture_id;
    insert into public.review_queue (kind, capture_id, work_id, payload)
      values ('pending_capture', m.capture_id, m.work_id,
              jsonb_build_object('late_match', true, 'similarity', m.similarity));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- A reviewer's yes on a pending capture (late matches and any other pending capture). Run by
-- the founder or a moderator from the SQL editor until there is a review screen. Points follow
-- record_capture: first verified capture of a work earns 10 x rarity, +20 for a first venue;
-- nothing for repeats, sensitive or needs_review works, flash, or no-photo venues.
create function public.confirm_capture(p_capture_id uuid)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c record;
  w record;
  v_repeat boolean;
  v_prior int;
  v_mult int;
  v_points int := 0;
begin
  select cp.id, cp.user_id, cp.work_id, cp.score, cp.flash_fired into c
    from public.captures cp where cp.id = p_capture_id and cp.status = 'pending' and cp.work_id is not null;
  if not found then
    raise exception 'capture % is not pending with a work', p_capture_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(c.user_id::text, 0));

  select wk.id, wk.sensitivity, wk.display_status, wk.venue_id, vn.photo_policy,
         extensions.st_y(wk.location::extensions.geometry) as lat,
         extensions.st_x(wk.location::extensions.geometry) as lng
    into w
    from public.works wk left join public.venues vn on vn.id = wk.venue_id
    where wk.id = c.work_id;
  if w.display_status not in ('on_view', 'outdoor') then
    raise exception 'work % is not on public view', c.work_id;
  end if;

  select exists (
    select 1 from public.captures x
    where x.user_id = c.user_id and x.work_id = c.work_id and x.status = 'verified'
  ) into v_repeat;

  update public.captures set status = 'verified' where id = c.id;
  update public.review_queue set status = 'resolved'
    where capture_id = c.id and kind = 'pending_capture' and status = 'open';

  -- A person confirmed it, so the evidence counts at least at the verified threshold.
  insert into public.provenance_events (work_id, capture_id, kind, observed_status, cell, confidence)
  values (c.work_id, c.id, 'corroborate', w.display_status,
          coalesce(w.venue_id::text, format('%s,%s', round(w.lat::numeric, 3), round(w.lng::numeric, 3))),
          greatest(c.score, 0.8));

  if not v_repeat
     and w.sensitivity = 'none'
     and not coalesce(c.flash_fired, false)
     and coalesce(w.photo_policy, 'unknown') <> 'prohibited' then
    select count(distinct x.user_id) into v_prior
      from public.captures x
      where x.work_id = c.work_id and x.status = 'verified' and x.user_id <> c.user_id;
    v_mult := case when v_prior < 5 then 3 when v_prior < 25 then 2 else 1 end;
    insert into public.points_ledger (user_id, capture_id, rule, points)
      values (c.user_id, c.id, format('first_capture_x%s', v_mult), 10 * v_mult);
    v_points := 10 * v_mult;

    if w.venue_id is not null and not exists (
      select 1 from public.captures x
      where x.user_id = c.user_id and x.venue_id = w.venue_id and x.status = 'verified' and x.id <> c.id
    ) then
      insert into public.points_ledger (user_id, capture_id, rule, points)
        values (c.user_id, c.id, 'new_venue', 20);
      v_points := v_points + 20;
    end if;
  end if;
  return v_points;
end;
$$;

-- For curators: venues where several different people captured something we could not
-- recognize lately. Counts only, never who or which photo. A cue to add works from open
-- sources, not evidence that any work is there.
create function public.unrecognized_venues(p_min_people integer default 3, p_days integer default 90)
returns table (venue_id uuid, venue_name text, people bigint, captures bigint, last_capture_on date)
language sql stable security definer set search_path = ''
as $$
  select v.id, v.name, count(distinct c.user_id), count(*), max(c.captured_on)
    from public.capture_fingerprints f
    join public.captures c on c.id = f.capture_id
    join public.venues v on v.id = f.venue_id
    where f.matched_at is null and c.captured_at > now() - make_interval(days => p_days)
    group by v.id, v.name
    having count(distinct c.user_id) >= p_min_people
    order by count(distinct c.user_id) desc, max(c.captured_on) desc;
$$;

do $$
begin
  revoke all on function public.save_capture_fingerprint(uuid, extensions.vector, text) from public, anon, authenticated;
  revoke all on function public.late_match_fingerprints(real) from public, anon, authenticated;
  revoke all on function public.confirm_capture(uuid) from public, anon, authenticated;
  revoke all on function public.unrecognized_venues(integer, integer) from public, anon, authenticated;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.capture_fingerprints to service_role;
    grant execute on function public.save_capture_fingerprint(uuid, extensions.vector, text) to service_role;
    grant execute on function public.late_match_fingerprints(real) to service_role;
    grant execute on function public.confirm_capture(uuid) to service_role;
    grant execute on function public.unrecognized_venues(integer, integer) to service_role;
  end if;
end $$;
