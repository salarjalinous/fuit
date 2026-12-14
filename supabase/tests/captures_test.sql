-- Captures, The Line helpers, points, retention, and access rules.
-- Run after migrations, as a superuser. Fails (raises) on the first broken rule.
\set ON_ERROR_STOP on
begin;

-- Fixtures ------------------------------------------------------------------
insert into auth.users (id, created_at) values
  ('10000000-0000-0000-0000-000000000001', now() - interval '30 days'),
  ('10000000-0000-0000-0000-000000000002', now() - interval '30 days');

insert into public.venues (id, name, kind, location, source_name, source_id, opted_out, photo_policy, geofence_m) values
  ('20000000-0000-0000-0000-000000000001', 'The Met Fifth Avenue', 'museum', 'SRID=4326;POINT(-73.9632 40.7794)', 'test', 'met', false, 'allowed', 300),
  ('20000000-0000-0000-0000-000000000002', 'Opted-out Gallery', 'museum', 'SRID=4326;POINT(-73.9640 40.7790)', 'test', 'optout', true, 'allowed', 150),
  ('20000000-0000-0000-0000-000000000003', 'No Photo House', 'museum', 'SRID=4326;POINT(-73.9800 40.7700)', 'test', 'nophoto', false, 'prohibited', 150);

insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity) values
  ('30000000-0000-0000-0000-000000000001', 'test', 'a', 'Work A', '20000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none'),
  ('30000000-0000-0000-0000-000000000002', 'test', 'b', 'Work B', '20000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none'),
  ('30000000-0000-0000-0000-000000000003', 'test', 'priv', 'Private work', null, 'SRID=4326;POINT(-73.9633 40.7795)', 'private', 'none'),
  ('30000000-0000-0000-0000-000000000004', 'test', 'off', 'Off view', '20000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'off_view', 'none'),
  ('30000000-0000-0000-0000-000000000005', 'test', 'opt', 'Opted out', '20000000-0000-0000-0000-000000000002', 'SRID=4326;POINT(-73.9640 40.7790)', 'on_view', 'none'),
  ('30000000-0000-0000-0000-000000000006', 'test', 'mummy', 'Mummy', '20000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'human_remains'),
  ('30000000-0000-0000-0000-000000000007', 'test', 'new', 'Needs review', '20000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'needs_review'),
  ('30000000-0000-0000-0000-000000000008', 'test', 'np', 'In a no-photo house', '20000000-0000-0000-0000-000000000003', 'SRID=4326;POINT(-73.9800 40.7700)', 'on_view', 'none'),
  ('30000000-0000-0000-0000-000000000009', 'test', 'bull', 'Charging Bull', null, 'SRID=4326;POINT(-74.0134 40.7056)', 'outdoor', 'none');

-- Unit basis vectors: work A on axis 1, work B on axis 2, private on axis 3.
create temp table basis as
  select i, (select array_agg(case when j = i then 1.0 else 0.0 end order by j) from generate_series(1, 512) j)::extensions.vector(512) as v
  from generate_series(1, 3) i;
insert into public.work_embeddings (work_id, image_url, model, embedding)
  select '30000000-0000-0000-0000-000000000001'::uuid, 'a.jpg', 'm', v from basis where i = 1
  union all select '30000000-0000-0000-0000-000000000002'::uuid, 'b.jpg', 'm', v from basis where i = 2
  union all select '30000000-0000-0000-0000-000000000003'::uuid, 'p.jpg', 'm', v from basis where i = 3;

-- Candidates: public works only, inside the geofence -------------------------
do $$
declare ids text[];
begin
  select array_agg(c.work_id::text order by c.work_id) into ids
    from public.capture_candidates(40.7795, -73.9631, 15) c;
  assert ids = array[
    '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002',
    '30000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000007'
  ], format('candidates at the Met: %s', ids);

  -- 2 km away with a good fix: nothing.
  assert not exists (select 1 from public.capture_candidates(40.7600, -73.9800, 10)),
    'candidates returned far from any work';

  -- Indoor mode (poor accuracy) still never returns private, off-view or opted-out works.
  assert not exists (
    select 1 from public.capture_candidates(40.7794, -73.9632, 400) c
    where c.work_id in ('30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004',
                        '30000000-0000-0000-0000-000000000005')
  ), 'indoor candidates leaked a non-public work';

  -- Poor accuracy widens the geofence by at most 100 m: 1 km from the Met with a
  -- 1 km accuracy finds nothing.
  assert not exists (select 1 from public.capture_candidates(40.7880, -73.9632, 1000)),
    'poor accuracy turned the geofence into a city block search';

  -- Outdoor works use a 60 m radius: 150 m away with a 10 m fix is outside.
  assert not exists (select 1 from public.capture_candidates(40.7070, -74.0134, 10)),
    'outdoor geofence too wide';
  assert exists (select 1 from public.capture_candidates(40.7057, -74.0134, 10)),
    'outdoor work missing at its point';
end $$;

-- Matching ------------------------------------------------------------------
do $$
declare top uuid; n int;
begin
  select m.work_id into top from public.match_embeddings(
    (select v from basis where i = 1),
    array['30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002']::uuid[], 'm'
  ) m order by m.similarity desc limit 1;
  assert top = '30000000-0000-0000-0000-000000000001', 'match_embeddings picked the wrong work';

  -- Global search never returns a private work, even on an exact match.
  select count(*) into n from public.match_global((select v from basis where i = 3), 'm') g
    where g.work_id = '30000000-0000-0000-0000-000000000003';
  assert n = 0, 'match_global returned a private work';
end $$;

-- Sessions ------------------------------------------------------------------
do $$
declare s record;
begin
  select * into s from public.start_capture_session('10000000-0000-0000-0000-000000000001');
  assert length(s.nonce) = 64, 'nonce should be 32 random bytes in hex';
  assert (select state from public.consume_capture_session(s.session_id, '10000000-0000-0000-0000-000000000002')) = 'missing',
    'another user consumed a session';
  assert (select state from public.consume_capture_session(s.session_id, '10000000-0000-0000-0000-000000000001')) = 'ok', 'first use';
  assert (select state from public.consume_capture_session(s.session_id, '10000000-0000-0000-0000-000000000001')) = 'used', 'reuse';
  assert (select opened_at from public.consume_capture_session(s.session_id, '10000000-0000-0000-0000-000000000001')) is not null,
    'session open time missing';
  update public.capture_sessions set used_at = null, expires_at = now() - interval '1 second' where id = s.session_id;
  assert (select state from public.consume_capture_session(s.session_id, '10000000-0000-0000-0000-000000000001')) = 'expired', 'expiry';
end $$;

-- Points --------------------------------------------------------------------
create temp table results (label text, capture_id uuid, points int, repeat boolean);

create function pg_temp.rec(label text, work uuid, status public.capture_status, flash boolean default false,
                            usr uuid default '10000000-0000-0000-0000-000000000001')
returns void language plpgsql as $$
begin
  insert into results
    select label, r.capture_id, r.points, r.repeat
    from public.record_capture(usr, work, null, null, now(), status, 0.9, '{}', '{}',
                               md5(label), 'm', flash, 40.7794, -73.9632, 12, null) r;
end $$;

do $$
begin
  perform pg_temp.rec('first A', '30000000-0000-0000-0000-000000000001', 'verified');
  perform pg_temp.rec('repeat A', '30000000-0000-0000-0000-000000000001', 'verified');
  perform pg_temp.rec('flash B', '30000000-0000-0000-0000-000000000002', 'verified', true);
  perform pg_temp.rec('pending B', '30000000-0000-0000-0000-000000000002', 'pending');
  perform pg_temp.rec('mummy', '30000000-0000-0000-0000-000000000006', 'verified');
  perform pg_temp.rec('needs review', '30000000-0000-0000-0000-000000000007', 'verified');
  perform pg_temp.rec('no photo', '30000000-0000-0000-0000-000000000008', 'verified');
  perform pg_temp.rec('rejected bull', '30000000-0000-0000-0000-000000000009', 'rejected');
  perform pg_temp.rec('bull', '30000000-0000-0000-0000-000000000009', 'verified');
  perform pg_temp.rec('user2 A', '30000000-0000-0000-0000-000000000001', 'verified', false, '10000000-0000-0000-0000-000000000002');
end $$;

do $$
declare r record;
begin
  for r in select * from results loop
    assert r.points = case r.label
      when 'first A' then 20        -- the visit to the Met today
      when 'bull' then 20           -- an outdoor work is its own place
      when 'user2 A' then 20        -- another person's own visit
      else 0                        -- repeat today, flash, pending, sensitive, no-photo venue, rejected
    end, format('%s earned %s points', r.label, r.points);
  end loop;
  assert (select repeat from results where label = 'repeat A'), 'repeat not detected';
  assert (select count(*) from public.review_queue where kind = 'pending_capture') = 1, 'pending capture not queued';
  assert (select count(*) from public.provenance_events where kind = 'corroborate') = 8,
    format('corroborations: %s', (select count(*) from public.provenance_events));
  assert (select captured_on from public.captures where image_sha256 = md5('first A'))
         = (now() at time zone 'America/New_York')::date, 'captured_on is not the NYC date';
end $$;

-- The same image cannot be recorded twice.
do $$
begin
  begin
    perform pg_temp.rec('first A', '30000000-0000-0000-0000-000000000001', 'verified');
    raise exception 'duplicate image accepted';
  exception when unique_violation then null;
  end;
end $$;

-- Behavior signals.
do $$
declare b record;
begin
  select * into b from public.capture_behavior('10000000-0000-0000-0000-000000000001', md5('first A'));
  assert b.captures_last_hour = 9, format('last hour %s', b.captures_last_hour);
  assert b.image_seen, 'image_seen false for a known hash';
  assert abs(b.last_lat - 40.7794) < 1e-6, 'last capture point missing';
end $$;

-- The hourly cap is enforced inside record_capture too (parallel uploads).
do $$
declare st public.capture_status; cid uuid;
begin
  insert into auth.users (id) values ('10000000-0000-0000-0000-000000000003');
  for i in 1..60 loop
    perform public.record_capture('10000000-0000-0000-0000-000000000003', null, null, null, now(), 'rejected', 0,
      '{}', '{}', md5('cap' || i), 'm', false, null, null, null, null);
  end loop;
  select r.capture_id, r.status into cid, st from public.record_capture('10000000-0000-0000-0000-000000000003',
    '30000000-0000-0000-0000-000000000002', null, null, now(), 'verified', 0.95, '{}', '{}', md5('cap61'), 'm',
    false, 40.7794, -73.9632, 10, null) r;
  assert (select status from public.captures where id = cid) = 'rejected', 'stored status not rejected';
  assert st = 'rejected', format('61st capture in an hour was %s', st);
end $$;

-- Retention: purge removes only expired precise points; the capture keeps its venue.
do $$
declare cid uuid; n int;
begin
  select capture_id into cid from results where label = 'first A';
  update public.capture_location set purge_after = now() - interval '1 minute' where capture_id = cid;
  select public.purge_capture_locations() into n;
  assert n = 1, format('purged %s rows', n);
  assert not exists (select 1 from public.capture_location where capture_id = cid), 'precise point survived';
  assert (select venue_id from public.captures where id = cid) = '20000000-0000-0000-0000-000000000001',
    'capture lost its venue';
end $$;

grant select on results to authenticated;

-- Client access -------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "10000000-0000-0000-0000-000000000001"}';

do $$
declare n int; t text;
begin
  select count(*) into n from public.captures;
  assert n = 9, format('user 1 sees %s captures', n);
  assert not exists (select 1 from public.captures where user_id <> auth.uid()), 'saw another user''s capture';
  assert not exists (select 1 from public.points_ledger where user_id <> auth.uid()), 'saw another user''s points';

  foreach t in array array['capture_location', 'work_embeddings', 'provenance_events', 'review_queue',
                           'capture_sessions', 'device_attest_keys'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'authenticated can read %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;

  -- Signals and hashes are not exposed.
  begin
    perform signals from public.captures limit 1;
    raise exception 'signals column readable';
  exception when insufficient_privilege then null;
  end;

  -- No direct inserts, and no calls to the service functions.
  begin
    insert into public.captures (user_id, captured_at, captured_on, status, score, image_sha256)
      values (auth.uid(), now(), current_date, 'verified', 1, 'x');
    raise exception 'client inserted a capture';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_capture(auth.uid(), null, null, null, now(), 'verified', 1, '{}', '{}', 'y', 'm',
                                  false, 0, 0, 0, null);
    raise exception 'client called record_capture';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.capture_candidates(40.7794, -73.9632, 10);
    raise exception 'client called capture_candidates';
  exception when insufficient_privilege then null;
  end;

  -- The only capture update a client may make is the photo opt-in, and only on its own rows.
  begin
    update public.captures set status = 'verified' where true;
    raise exception 'client changed a capture status';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Field notes: own verified or pending captures only, private.
do $$
declare mine uuid; rejected uuid;
begin
  select capture_id into mine from results where label = 'bull';
  select capture_id into rejected from results where label = 'rejected bull';
  insert into public.capture_notes (capture_id, user_id, reaction, feelings, body)
    values (mine, auth.uid(), 'moved', array['calm'], 'Smaller than I thought.');
  begin
    insert into public.capture_notes (capture_id, user_id, reaction) values (rejected, auth.uid(), 'glad');
    raise exception 'note on a rejected capture accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.capture_notes (capture_id, user_id, reaction, feelings)
      values (mine, auth.uid(), 'glad', array['a', 'b', 'c', 'd']);
    raise exception 'four feelings accepted';
  exception when check_violation or unique_violation then null;
  end;
end $$;

set local request.jwt.claims = '{"sub": "10000000-0000-0000-0000-000000000002"}';
do $$
begin
  assert not exists (select 1 from public.capture_notes), 'user 2 read user 1''s note';
  assert (select count(*) from public.captures) = 1, 'user 2 should see only their own capture';
end $$;

reset role;
\echo 'captures_test: all assertions passed'
rollback;
