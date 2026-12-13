-- Run after migrations, as a superuser. Fails (raises) on the first broken rule.
-- Usage: scripts/test-db.sh
\set ON_ERROR_STOP on
begin;

insert into public.venues (id, name, kind, location, source_name, source_id, opted_out) values
  ('00000000-0000-0000-0000-000000000001', 'The Met Fifth Avenue', 'museum',
   'SRID=4326;POINT(-73.9632 40.7794)', 'test', 'met', false),
  ('00000000-0000-0000-0000-000000000002', 'Opted-out Gallery', 'museum',
   'SRID=4326;POINT(-73.9640 40.7790)', 'test', 'optout', true);

insert into public.works (source_name, source_id, title, venue_id, location, display_status, sensitivity, source_record) values
  ('test', 'on-view',  'On view',  '00000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view',  'none', '{"secret": true}'),
  ('test', 'private',  'Private',  null,                                   'SRID=4326;POINT(-73.9633 40.7795)', 'private',  'none', null),
  ('test', 'off-view', 'Off view', '00000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'off_view', 'none', null),
  ('test', 'unknown',  'Unknown',  null,                                   'SRID=4326;POINT(-73.9634 40.7794)', 'unknown',  'none', null),
  ('test', 'optout',   'At opted-out venue', '00000000-0000-0000-0000-000000000002', 'SRID=4326;POINT(-73.9640 40.7790)', 'on_view', 'none', null),
  ('test', 'bull',     'Charging Bull', null, 'SRID=4326;POINT(-74.0134 40.7056)', 'outdoor', 'none', null),
  ('test', 'cleo',     'Cleopatra''s Needle', null, 'SRID=4326;POINT(-73.9654 40.7796)', 'outdoor', 'none', null);

-- Defaults are conservative.
do $$
declare s public.sensitivity;
begin
  insert into public.works (source_name, source_id, title, location)
    values ('test', 'defaults', 'Defaults', 'SRID=4326;POINT(-73.97 40.77)') returning sensitivity into s;
  assert s = 'needs_review', 'sensitivity should default to needs_review';
  delete from public.works where source_id = 'defaults';
end $$;

-- Images require a license.
do $$
begin
  begin
    insert into public.works (source_name, source_id, title, location, image_url)
      values ('test', 'nolicense', 'X', 'SRID=4326;POINT(-73.97 40.77)', 'https://example.org/x.jpg');
    raise exception 'image without license was accepted';
  exception when check_violation then null;
  end;
end $$;

set local role anon;

do $$
declare ids text[];
begin
  -- Table reads: only public rows, never private / off view / unknown / opted out.
  select array_agg(source_id order by source_id) into ids from public.works;
  assert ids = array['bull', 'cleo', 'on-view'], format('anon sees %s', ids);

  -- Nearby query around the Met, 300 m.
  select array_agg(n.title order by n.distance_m) into ids
    from public.nearby_works(40.7794, -73.9632, 300) n;
  assert ids = array['On view', 'Cleopatra''s Needle'], format('nearby 300 m returned %s', ids);

  -- Radius is capped at 5 km: Charging Bull (about 9.2 km away) never appears.
  assert not exists (select 1 from public.nearby_works(40.7794, -73.9632, 100000) where title = 'Charging Bull'),
    'radius cap not applied';

  -- Near Bowling Green it does.
  assert exists (select 1 from public.nearby_works(40.7050, -74.0130, 500) where title = 'Charging Bull'),
    'Charging Bull missing near Bowling Green';

  -- Invalid coordinates return nothing instead of erroring.
  assert not exists (select 1 from public.nearby_works(95, 0, 500)), 'invalid lat returned rows';

  -- Distances are real meters.
  assert (select round(distance_m) from public.nearby_works(40.7794, -73.9632, 300) where title = 'Cleopatra''s Needle')
    between 170 and 200, 'distance looks wrong';

  -- Opted-out venue is hidden.
  select array_agg(name) into ids from public.venues;
  assert ids = array['The Met Fifth Avenue'], format('anon venues %s', ids);
end $$;

-- Raw source record is not readable by clients.
do $$
begin
  begin
    perform source_record from public.works;
    raise exception 'anon could read source_record';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Clients cannot write.
do $$
begin
  begin
    insert into public.works (source_name, source_id, title, location)
      values ('x', 'y', 'z', 'SRID=4326;POINT(0 0)');
    raise exception 'anon insert succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
\echo 'public_catalog_test: all assertions passed'
rollback;
