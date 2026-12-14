-- Fuit captures and The Line (docs/specs/capture.md).
-- Data model approved by Salar on 2026-12-13 (PRD section 7).
--
-- Rules enforced here:
--   Privacy: precise capture location lives only in capture_location, which no
--     client role can read, and is purged 30 days after capture. Captures keep
--     the venue (or the work, for outdoor works) and nothing finer.
--   Art-side 1: candidate and global matching only consider on-view or outdoor
--     works at venues that have not opted out.
--   Art-side 4 and 5: no points for flash, no-photo venues, sensitive or
--     needs_review works, pending captures, or repeats.
--   Writes to captures happen only through record_capture, which only the
--     service role (the verify-capture Edge Function) may call.

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Building-level geofence per venue (catalog data, not user data).
alter table public.venues add column geofence_m integer not null default 150
  check (geofence_m between 25 and 1000);

create type public.capture_status as enum ('verified', 'pending', 'rejected');
create type public.provenance_kind as enum ('corroborate', 'challenge');
create type public.review_kind as enum ('missing_work', 'challenge', 'pending_capture', 'sensitivity');
create type public.visit_reaction as enum ('moved', 'glad', 'not_for_me');

-- Reference embeddings for recognition. Service role only.
create table public.work_embeddings (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  image_url text not null,
  model text not null,
  embedding extensions.vector(512) not null,
  created_at timestamptz not null default now(),
  unique (work_id, image_url, model)
);
create index work_embeddings_work_idx on public.work_embeddings (work_id);
create index work_embeddings_hnsw on public.work_embeddings
  using hnsw (embedding extensions.vector_cosine_ops);

-- One-time camera sessions: proof the photo came from an in-app camera.
create table public.capture_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nonce text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes',
  used_at timestamptz
);
create index capture_sessions_user_idx on public.capture_sessions (user_id, created_at desc);

create table public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  work_id uuid references public.works (id) on delete set null,
  venue_id uuid references public.venues (id) on delete set null,
  session_id uuid references public.capture_sessions (id) on delete set null,
  captured_at timestamptz not null,
  received_at timestamptz not null default now(),
  -- Local calendar date at the venue, used in the stamp and for streaks.
  captured_on date not null,
  status public.capture_status not null,
  score real not null check (score between 0 and 1),
  reasons text[] not null default '{}',
  -- Scoring inputs without coordinates (motion stats, timings, attest result).
  signals jsonb not null default '{}',
  image_sha256 text not null,
  model text,
  flash_fired boolean not null default false,
  photo_path text,
  photo_public boolean not null default false,
  created_at timestamptz not null default now(),
  constraint photo_public_needs_photo check (not photo_public or photo_path is not null)
);
create index captures_user_idx on public.captures (user_id, captured_at desc);
create index captures_work_idx on public.captures (work_id) where status = 'verified';
create unique index captures_image_sha_idx on public.captures (image_sha256);

-- Precise location at shutter. No client access; purged after 30 days.
create table public.capture_location (
  capture_id uuid primary key references public.captures (id) on delete cascade,
  location extensions.geography(point, 4326) not null,
  accuracy_m real not null,
  purge_after timestamptz not null
);
create index capture_location_purge_idx on public.capture_location (purge_after);

-- Append-only points ledger; totals are always recomputed from it.
create table public.points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  capture_id uuid references public.captures (id) on delete cascade,
  rule text not null,
  points integer not null,
  created_at timestamptz not null default now()
);
create index points_ledger_user_idx on public.points_ledger (user_id);

-- Internal provenance evidence. Never readable by clients.
create table public.provenance_events (
  id bigint generated always as identity primary key,
  work_id uuid not null references public.works (id) on delete cascade,
  capture_id uuid references public.captures (id) on delete set null,
  kind public.provenance_kind not null,
  observed_status public.display_status,
  -- Venue id, or a 3-decimal cell (about 110 m) for outdoor works.
  cell text not null,
  confidence real not null check (confidence between 0 and 1),
  created_at timestamptz not null default now()
);
create index provenance_events_work_idx on public.provenance_events (work_id);

create table public.review_queue (
  id bigint generated always as identity primary key,
  kind public.review_kind not null,
  capture_id uuid references public.captures (id) on delete cascade,
  work_id uuid references public.works (id) on delete cascade,
  payload jsonb not null default '{}',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

-- Field notes rate the visit, not the art (decided 2026-12-13). Private.
create table public.capture_notes (
  capture_id uuid primary key references public.captures (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reaction public.visit_reaction,
  feelings text[] not null default '{}' check (cardinality(feelings) <= 3),
  body text check (char_length(body) <= 280),
  visibility text not null default 'private' check (visibility in ('private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger capture_notes_touch before update on public.capture_notes
  for each row execute function public.touch_updated_at();

-- App Attest keys, registered once per device install.
create table public.device_attest_keys (
  key_id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  public_key text not null,
  counter bigint not null default 0,
  created_at timestamptz not null default now()
);

-- RLS and grants ------------------------------------------------------------

alter table public.work_embeddings enable row level security;
alter table public.capture_sessions enable row level security;
alter table public.captures enable row level security;
alter table public.capture_location enable row level security;
alter table public.points_ledger enable row level security;
alter table public.provenance_events enable row level security;
alter table public.review_queue enable row level security;
alter table public.capture_notes enable row level security;
alter table public.device_attest_keys enable row level security;

revoke all on public.work_embeddings, public.capture_sessions, public.captures,
  public.capture_location, public.points_ledger, public.provenance_events,
  public.review_queue, public.capture_notes, public.device_attest_keys
  from anon, authenticated;

create policy captures_own_read on public.captures
  for select to authenticated using (user_id = (select auth.uid()));
grant select (
  id, user_id, work_id, venue_id, captured_at, captured_on, status, score, reasons,
  flash_fired, photo_path, photo_public, created_at
) on public.captures to authenticated;
-- The only client write: choosing to show one's own photo (per-photo opt-in).
create policy captures_own_photo_toggle on public.captures
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (photo_public) on public.captures to authenticated;

create policy points_own_read on public.points_ledger
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.points_ledger to authenticated;

create policy notes_own_read on public.capture_notes
  for select to authenticated using (user_id = (select auth.uid()));
create policy notes_own_write on public.capture_notes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.captures c
      where c.id = capture_id and c.user_id = (select auth.uid())
        and c.status in ('verified', 'pending')
    )
  );
create policy notes_own_update on public.capture_notes
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notes_own_delete on public.capture_notes
  for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.capture_notes to authenticated;
grant insert (capture_id, user_id, reaction, feelings, body) on public.capture_notes to authenticated;
grant update (reaction, feelings, body) on public.capture_notes to authenticated;

-- Functions for the verify-capture Edge Function (service role only) ---------

-- Opens a camera session for the calling user.
create function public.start_capture_session(p_user_id uuid)
returns table (session_id uuid, nonce text, expires_at timestamptz)
language sql volatile security definer set search_path = ''
as $$
  insert into public.capture_sessions (user_id) values (p_user_id)
  returning id, nonce, expires_at
$$;

-- Marks a session used. Returns ok, missing, expired, or used.
create function public.consume_capture_session(p_session_id uuid, p_user_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare s public.capture_sessions;
begin
  select * into s from public.capture_sessions
    where id = p_session_id and user_id = p_user_id for update;
  if not found then return 'missing'; end if;
  if s.used_at is not null then return 'used'; end if;
  if s.expires_at < now() then return 'expired'; end if;
  update public.capture_sessions set used_at = now() where id = p_session_id;
  return 'ok';
end;
$$;

create function public.session_nonce(p_session_id uuid, p_user_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select nonce from public.capture_sessions where id = p_session_id and user_id = p_user_id
$$;

-- Works the device could be standing in front of. Public works only.
-- Normal mode: works whose geofence (venue geofence_m, or 60 m for outdoor
-- works) plus twice the fix accuracy contains the fix. Indoor mode (accuracy
-- over 100 m): every work at the nearest venue within 1 km as well.
create function public.capture_candidates(lat double precision, lng double precision, accuracy_m double precision)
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
      and extensions.st_dwithin(v.location, q.pt, 1000)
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
      extensions.st_distance(w.location, q.pt) <= coalesce(v.geofence_m, 60) + 2 * q.acc
      or w.venue_id in (select id from nearest_venue)
    )
  order by 7, w.id
  limit 5000
$$;

-- Best similarity per candidate work for a capture embedding.
create function public.match_embeddings(query extensions.vector(512), work_ids uuid[], p_model text)
returns table (work_id uuid, similarity double precision)
language sql stable security definer set search_path = ''
as $$
  select e.work_id, max(1 - (e.embedding operator(extensions.<=>) query)) as similarity
  from public.work_embeddings e
  where e.work_id = any (work_ids) and e.model = p_model
  group by e.work_id
  order by similarity desc
  limit 10
$$;

-- Nearest public works anywhere, for the "not here" check.
create function public.match_global(query extensions.vector(512), p_model text)
returns table (work_id uuid, similarity double precision, venue_id uuid)
language sql stable security definer set search_path = ''
as $$
  select m.work_id, m.similarity, w.venue_id
  from (
    select e.work_id, 1 - (e.embedding operator(extensions.<=>) query) as similarity
    from public.work_embeddings e
    where e.model = p_model
    order by e.embedding operator(extensions.<=>) query
    limit 20
  ) m
  join public.works w on w.id = m.work_id
  left join public.venues v on v.id = w.venue_id
  where w.display_status in ('on_view', 'outdoor') and (v.id is null or not v.opted_out)
  order by m.similarity desc
  limit 3
$$;

-- Behavior signals for scoring: recent counts, last capture point, account age,
-- and whether this image was seen before.
create function public.capture_behavior(p_user_id uuid, p_image_sha256 text)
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
    order by c.captured_at desc
    limit 1
  ) last on true
$$;

-- Writes a scored capture, its precise location, points, provenance, and any
-- review item in one transaction. Points rules: docs/specs/capture.md section 5.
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
returns table (capture_id uuid, captured_on date, points integer, repeat boolean)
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
begin
  if p_work_id is not null then
    select wk.id, wk.sensitivity, wk.display_status, wk.venue_id, vn.photo_policy,
           extensions.st_y(wk.location::extensions.geometry) as lat,
           extensions.st_x(wk.location::extensions.geometry) as lng
      into w
      from public.works wk left join public.venues vn on vn.id = wk.venue_id
      where wk.id = p_work_id;
    select exists (
      select 1 from public.captures c
      where c.user_id = p_user_id and c.work_id = p_work_id and c.status = 'verified'
    ) into v_repeat;
  end if;

  insert into public.captures (
    id, user_id, work_id, venue_id, session_id, captured_at, captured_on, status, score,
    reasons, signals, image_sha256, model, flash_fired, photo_path
  ) values (
    v_id, p_user_id, p_work_id, coalesce(p_venue_id, w.venue_id), p_session_id, p_captured_at,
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

  return query select v_id, v_on, v_points, v_repeat;
end;
$$;

-- Deletes precise capture points past their retention date. Scheduled daily.
create function public.purge_capture_locations()
returns integer
language sql volatile security definer set search_path = ''
as $$
  with d as (delete from public.capture_location where purge_after < now() returning 1)
  select count(*)::int from d
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'start_capture_session(uuid)',
    'consume_capture_session(uuid, uuid)',
    'session_nonce(uuid, uuid)',
    'capture_candidates(double precision, double precision, double precision)',
    'match_embeddings(extensions.vector, uuid[], text)',
    'match_global(extensions.vector, text)',
    'capture_behavior(uuid, text)',
    'record_capture(uuid, uuid, uuid, uuid, timestamptz, public.capture_status, real, text[], jsonb, text, text, boolean, double precision, double precision, real, text)',
    'purge_capture_locations()'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;

-- Daily purge where pg_cron exists (hosted Supabase). CI has no pg_cron.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('purge-capture-locations', '17 4 * * *', 'select public.purge_capture_locations()');
  end if;
end $$;

-- Private bucket for capture photos, readable only by their owner.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('captures', 'captures', false, 2097152, array['image/jpeg'])
    on conflict (id) do nothing;
    execute $p$
      create policy captures_owner_read on storage.objects for select to authenticated
      using (bucket_id = 'captures' and (storage.foldername(name))[1] = (select auth.uid())::text)
    $p$;
  end if;
end $$;
