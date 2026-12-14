-- Social hardening: day-boundary release, outdoor works hidden, rate limits,
-- sticky declines, silent report_user, terms only through accept_terms.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('70000000-0000-0000-0000-00000000000a'),
  ('70000000-0000-0000-0000-00000000000b');
update public.profiles set username = 'amy', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14'
  where id = '70000000-0000-0000-0000-00000000000a';
update public.profiles set username = 'bob', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14'
  where id = '70000000-0000-0000-0000-00000000000b';
insert into public.follows (follower_id, followee_id, status, accepted_at) values
  ('70000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-00000000000b', 'accepted', now());

insert into public.venues (id, name, kind, location, source_name, source_id) values
  ('71000000-0000-0000-0000-000000000001', 'The Met', 'museum', 'SRID=4326;POINT(-73.9632 40.7794)', 't', 'met'),
  ('71000000-0000-0000-0000-000000000002', 'Central Park', 'park', 'SRID=4326;POINT(-73.97 40.77)', 't', 'cp');
insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity) values
  ('72000000-0000-0000-0000-000000000001', 't', 'a', 'Painting', '71000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none'),
  ('72000000-0000-0000-0000-000000000002', 't', 'b', 'Statue', '71000000-0000-0000-0000-000000000002', 'SRID=4326;POINT(-73.97 40.77)', 'outdoor', 'none');

-- Captured 30 h ago but on the New York day before yesterday's boundary rule: shows
-- only when its New York date is at least two days back.
insert into public.captures (id, user_id, work_id, venue_id, captured_at, captured_on, status, score, image_sha256) values
  ('73000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-00000000000b', '72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000001',
    now() - interval '30 hours', (now() at time zone 'America/New_York')::date - 1, 'verified', 0.9, 'h1'),
  ('73000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-00000000000b', '72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000001',
    now() - interval '3 days', (now() at time zone 'America/New_York')::date - 3, 'verified', 0.9, 'h2'),
  ('73000000-0000-0000-0000-000000000003', '70000000-0000-0000-0000-00000000000b', '72000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-000000000002',
    now() - interval '3 days', (now() at time zone 'America/New_York')::date - 3, 'verified', 0.9, 'h3');

set local role authenticated;
set local request.jwt.claims = '{"sub": "70000000-0000-0000-0000-00000000000a"}';

do $$ begin
  -- Only the museum capture from three New York days ago: not yesterday's, not the outdoor statue.
  assert (select array_agg(capture_id) from public.friends_activity()) = array['73000000-0000-0000-0000-000000000002'::uuid],
    'day boundary or outdoor rule not applied';

  -- Terms cannot be set directly.
  begin update public.profiles set terms_accepted_at = now() where id = auth.uid();
    raise exception 'client set terms_accepted_at'; exception when insufficient_privilege then null; end;
  begin perform public.accept_terms('2020-01-01'); raise exception 'old terms version accepted';
    exception when check_violation then null; end;

  -- report_user is silent for unknown names but still counts.
  perform public.report_user('nobody_here', 'spam');

  -- find_user: 30 an hour, counting misses too.
  for i in 1..30 loop perform public.find_user('nobody_' || i); end loop;
  begin perform public.find_user('bob'); raise exception 'find_user not rate limited';
    exception when program_limit_exceeded then null; end;
end $$;

-- Declines stick: Bob unfollows, Amy asks again, Bob declines, Amy still sees pending
-- and nothing reaches Bob again for 30 days.
reset role;
delete from public.follows;
delete from public.social_rate_events;
set local role authenticated;
set local request.jwt.claims = '{"sub": "70000000-0000-0000-0000-00000000000a"}';
do $$ begin assert public.request_follow('bob') = 'pending', 'request not pending'; end $$;
set local request.jwt.claims = '{"sub": "70000000-0000-0000-0000-00000000000b"}';
do $$ begin
  perform public.respond_follow('amy', false);
  assert (select count(*) from public.my_connections() where username = 'amy') = 0, 'declined request still listed for bob';
end $$;
set local request.jwt.claims = '{"sub": "70000000-0000-0000-0000-00000000000a"}';
do $$ begin
  assert public.request_follow('bob') = 'pending', 'decline revealed';
  assert (select kind from public.my_connections() where username = 'bob') = 'requested', 'decline shown to requester';
end $$;
set local request.jwt.claims = '{"sub": "70000000-0000-0000-0000-00000000000b"}';
do $$ begin
  assert (select count(*) from public.my_connections() where kind = 'request') = 0, 're-request reached bob within 30 days';
end $$;

rollback;
\echo 'social_hardening_test: all assertions passed'
