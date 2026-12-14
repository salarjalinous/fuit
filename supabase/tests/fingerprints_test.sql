-- Works not in the catalog: fingerprints of unrecognized captures, late matches, review confirm.
-- Run after migrations, as a superuser. Fails (raises) on the first broken rule.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, created_at) values
  ('11000000-0000-0000-0000-000000000001', now() - interval '30 days'),
  ('11000000-0000-0000-0000-000000000002', now() - interval '30 days');

insert into public.venues (id, name, kind, location, source_name, source_id, opted_out, photo_policy, geofence_m) values
  ('21000000-0000-0000-0000-000000000001', 'Small Gallery', 'museum', 'SRID=4326;POINT(-73.9900 40.7300)', 'test', 'small', false, 'allowed', 100),
  ('21000000-0000-0000-0000-000000000002', 'Opted-out Gallery', 'museum', 'SRID=4326;POINT(-73.9910 40.7310)', 'test', 'opt', true, 'allowed', 100);

-- Unit basis vectors: axis 1 is the unknown work, axis 2 something else.
create temp table basis as
  select i, (select array_agg(case when j = i then 1.0 else 0.0 end order by j) from generate_series(1, 512) j)::extensions.vector(512) as v
  from generate_series(1, 3) i;

create function pg_temp.rec(usr uuid, venue uuid, status public.capture_status, reasons text[], label text)
returns uuid language sql as $$
  select r.capture_id from public.record_capture(usr, null, venue, null, now() - interval '1 day', status, 0, reasons,
    '{}', md5(label), 'm', false, 40.7300, -73.9900, 10, null) r;
$$;

do $$
declare
  unknown uuid := pg_temp.rec('11000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', 'rejected', array['unrecognized'], 'unknown');
  spoofed uuid := pg_temp.rec('11000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', 'rejected', array['mock_location'], 'spoofed');
  nowhere uuid := pg_temp.rec('11000000-0000-0000-0000-000000000001', null, 'rejected', array['unrecognized'], 'nowhere');
  other uuid := pg_temp.rec('11000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000001', 'rejected', array['unrecognized'], 'other');
  opted uuid := pg_temp.rec('11000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', 'rejected', array['unrecognized'], 'opted');
  axis1 extensions.vector(512) := (select v from basis where i = 1);
  axis2 extensions.vector(512) := (select v from basis where i = 2);
  pts integer;
  failed boolean := false;
begin
  -- Only a capture rejected for `unrecognized` alone, at a venue, keeps a fingerprint.
  assert public.save_capture_fingerprint(unknown, axis1, 'm'), 'unrecognized capture kept no fingerprint';
  assert not public.save_capture_fingerprint(unknown, axis1, 'm'), 'fingerprint saved twice';
  assert not public.save_capture_fingerprint(spoofed, axis1, 'm'), 'kept a fingerprint for a mock-location capture';
  assert not public.save_capture_fingerprint(nowhere, axis1, 'm'), 'kept a fingerprint with no venue';
  assert public.save_capture_fingerprint(other, axis2, 'm'), 'second person kept no fingerprint';
  assert public.save_capture_fingerprint(opted, axis1, 'm'), 'opted-out venue capture kept no fingerprint';
  assert (select expires_at::date from public.capture_fingerprints where capture_id = unknown)
    = ((now() - interval '1 day') + interval '1 year')::date, 'fingerprint does not expire a year after the capture';

  -- Nothing in the catalog matches yet.
  assert public.late_match_fingerprints() = 0, 'late match without a matching work';

  -- Curators see counts per venue, never who.
  assert (select people from public.unrecognized_venues(2, 90) where venue_id = '21000000-0000-0000-0000-000000000001') = 2,
    'unrecognized_venues did not count two people at the gallery';
  assert not exists (select 1 from public.unrecognized_venues(3, 90)), 'unrecognized_venues ignored the minimum';

  -- The work is added to the catalog at that venue (and at the opted-out one), then embedded.
  insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity) values
    ('31000000-0000-0000-0000-000000000001', 'test', 'found', 'Found work', '21000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9900 40.7300)', 'on_view', 'none'),
    ('31000000-0000-0000-0000-000000000002', 'test', 'optw', 'Opted-out work', '21000000-0000-0000-0000-000000000002', 'SRID=4326;POINT(-73.9910 40.7310)', 'on_view', 'none'),
    ('31000000-0000-0000-0000-000000000003', 'test', 'private', 'Private work', '21000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9900 40.7300)', 'private', 'none');
  insert into public.work_embeddings (work_id, image_url, model, embedding) values
    ('31000000-0000-0000-0000-000000000001', 'f.jpg', 'm', axis1),
    ('31000000-0000-0000-0000-000000000002', 'o.jpg', 'm', axis1),
    ('31000000-0000-0000-0000-000000000003', 'p.jpg', 'm', axis2);

  -- Only the public work at an opted-in venue matches, and only the similar fingerprint.
  assert public.late_match_fingerprints() = 1, 'late match did not move exactly one capture';
  assert (select status from public.captures where id = unknown) = 'pending', 'late match did not make the capture pending';
  assert (select work_id from public.captures where id = unknown) = '31000000-0000-0000-0000-000000000001', 'late match set the wrong work';
  assert (select reasons from public.captures where id = unknown) = array['late_match'], 'late match reason missing';
  assert exists (select 1 from public.review_queue where capture_id = unknown and kind = 'pending_capture' and status = 'open'
                 and (payload ->> 'late_match')::boolean), 'late match not sent to review';
  assert (select status from public.captures where id = other) = 'rejected', 'a private work verified a capture';
  assert (select status from public.captures where id = opted) = 'rejected', 'an opted-out venue verified a capture';
  assert not exists (select 1 from public.points_ledger where capture_id = unknown), 'points before review';
  assert public.late_match_fingerprints() = 0, 'late match ran twice on the same fingerprint';

  -- A reviewer confirms: verified, corroborated, and the visit points for that day.
  pts := public.confirm_capture(unknown);
  assert pts = 20, format('confirm awarded %s points, expected 20', pts);
  assert (select status from public.captures where id = unknown) = 'verified', 'confirm did not verify';
  assert (select status from public.review_queue where capture_id = unknown) = 'resolved', 'review not resolved';
  assert exists (select 1 from public.provenance_events where capture_id = unknown and kind = 'corroborate'
                 and confidence >= 0.8), 'no corroboration recorded';
  assert (select sum(points) from public.points_ledger where capture_id = unknown) = 20, 'ledger does not match';
  assert (select rule from public.points_ledger where capture_id = unknown) = 'visit', 'late match did not earn the visit';

  -- Confirm only works once, and only on a pending capture with a work.
  begin
    perform public.confirm_capture(unknown);
  exception when others then failed := true;
  end;
  assert failed, 'confirmed a capture twice';
  failed := false;
  begin
    perform public.confirm_capture(spoofed);
  exception when others then failed := true;
  end;
  assert failed, 'confirmed a rejected capture';

  -- Unmatched fingerprints are deleted once expired.
  update public.capture_fingerprints set expires_at = now() - interval '1 minute' where capture_id = other;
  perform public.late_match_fingerprints();
  assert not exists (select 1 from public.capture_fingerprints where capture_id = other), 'expired fingerprint kept';

  -- Deleting the account deletes its fingerprints with its captures.
  delete from auth.users where id = '11000000-0000-0000-0000-000000000002';
  assert not exists (select 1 from public.capture_fingerprints where capture_id = opted), 'fingerprint outlived the account';
end $$;

-- Client roles reach none of it.
do $$
begin
  assert not has_function_privilege('authenticated', 'public.save_capture_fingerprint(uuid, extensions.vector, text)', 'execute'),
    'clients can save fingerprints';
  assert not has_function_privilege('authenticated', 'public.late_match_fingerprints(real)', 'execute'), 'clients can run late matches';
  assert not has_function_privilege('authenticated', 'public.confirm_capture(uuid)', 'execute'), 'clients can confirm captures';
  assert not has_function_privilege('authenticated', 'public.unrecognized_venues(integer, integer)', 'execute'),
    'clients can list unrecognized venues';
end $$;

\echo 'fingerprints_test: all assertions passed'
rollback;
