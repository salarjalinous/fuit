-- Points for the visit, not each work (decided by Salar 2026-12-14).
-- Run after migrations, as a superuser. Fails (raises) on the first broken rule.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, created_at) values ('12000000-0000-0000-0000-000000000001', now() - interval '30 days');

insert into public.venues (id, name, kind, location, source_name, source_id, opted_out, photo_policy, geofence_m) values
  ('22000000-0000-0000-0000-000000000001', 'Museum', 'museum', 'SRID=4326;POINT(-73.9632 40.7794)', 'test', 'vm', false, 'allowed', 300),
  ('22000000-0000-0000-0000-000000000002', 'Gallery', 'museum', 'SRID=4326;POINT(-73.9900 40.7300)', 'test', 'vg', false, 'allowed', 100);

-- Seven ordinary works and one sensitive work at the museum, one at the gallery, one outdoor.
insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity)
  select ('32000000-0000-0000-0000-00000000000' || i)::uuid, 'test', 'vw' || i, 'Work ' || i,
         '22000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none'
    from generate_series(1, 7) i;
insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity) values
  ('32000000-0000-0000-0000-000000000008', 'test', 'vw8', 'Remains', '22000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'human_remains'),
  ('32000000-0000-0000-0000-000000000009', 'test', 'vw9', 'Gallery work', '22000000-0000-0000-0000-000000000002', 'SRID=4326;POINT(-73.9900 40.7300)', 'on_view', 'none'),
  ('32000000-0000-0000-0000-000000000010', 'test', 'vw10', 'Statue', null, 'SRID=4326;POINT(-74.0134 40.7056)', 'outdoor', 'none');

create temp table got (label text, points int, place_scored int, capture_id uuid);

-- Records one capture at 3 PM New York time on the given day (December 2026).
create function pg_temp.cap(label text, work int, day int, status public.capture_status default 'verified',
                            flash boolean default false)
returns void language plpgsql as $$
begin
  insert into got
    select label, r.points, r.place_scored, r.capture_id
    from public.record_capture('12000000-0000-0000-0000-000000000001',
      ('32000000-0000-0000-0000-0000000000' || lpad(work::text, 2, '0'))::uuid, null, null,
      make_timestamptz(2026, 12, day, 15, 0, 0, 'America/New_York'), status, 0.9, '{}', '{}', md5(label), 'm', flash,
      40.7794, -73.9632, 10, null) r;
end $$;

create function pg_temp.pts(label text) returns int language sql as $$ select points from got where got.label = $1 $$;

do $$
begin
  -- A sensitive work first: no points, and it does not open the visit.
  perform pg_temp.cap('remains', 8, 20);
  -- The visit, then four more, then nothing.
  perform pg_temp.cap('w1', 1, 20);
  perform pg_temp.cap('w1 again', 1, 20);
  perform pg_temp.cap('w2 flash', 2, 20, 'verified', true);
  perform pg_temp.cap('w3', 3, 20);
  perform pg_temp.cap('w4', 4, 20);
  perform pg_temp.cap('w5', 5, 20);
  perform pg_temp.cap('w6', 6, 20);
  perform pg_temp.cap('w7', 7, 20);
  -- Other places the same day are their own visits.
  perform pg_temp.cap('gallery', 9, 20);
  perform pg_temp.cap('statue', 10, 20);
  -- A return visit the next day scores again, even for a work already captured.
  perform pg_temp.cap('w1 next day', 1, 21);
  perform pg_temp.cap('w7 pending next day', 7, 21, 'pending');
end $$;

do $$
declare r record;
begin
  for r in select * from got loop
    assert r.points = case r.label
      when 'w1' then 20 when 'gallery' then 20 when 'statue' then 20 when 'w1 next day' then 20
      when 'w3' then 5 when 'w4' then 5 when 'w5' then 5 when 'w6' then 5
      else 0
    end, format('%s earned %s points', r.label, r.points);
  end loop;
  assert (select place_scored from got where label = 'w6') = 5, 'the fifth scoring capture is not counted as five';
  assert (select place_scored from got where label = 'w7') = 5, 'a capture after the cap does not report the cap';
  assert (select place_scored from got where label = 'w1 again') = 1, 'a repeat used up a slot';
  assert (select sum(pl.points) from public.points_ledger pl join got on got.capture_id = pl.capture_id
          where got.label like 'w%' and got.label not like '%next day') = 40, 'more than 40 points at one place in a day';
  assert (select count(*) from public.points_ledger where rule = 'visit') = 4, 'visit rule count';
  assert not exists (select 1 from public.points_ledger where rule like 'first_capture%' or rule = 'new_venue'),
    'old per-work rules still written';
  -- Every capture is kept, scored or not.
  assert (select count(*) from public.captures where user_id = '12000000-0000-0000-0000-000000000001') = 13,
    'a capture past the cap was not saved';
end $$;

-- A reviewer's confirm follows the same rules: the second capture of the next day's visit.
do $$
begin
  assert public.confirm_capture((select capture_id from got where label = 'w7 pending next day')) = 5,
    'confirm did not add the visit capture bonus';
end $$;

\echo 'visit_points_test: all assertions passed'
rollback;
