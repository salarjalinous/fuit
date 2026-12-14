-- Social safety core: age and terms gate, approval-only follows, blocks both ways,
-- activity with a 24 h delay and venue/day only, reports, and the text filter.
\set ON_ERROR_STOP on
begin;

-- a, b, c are adults with terms; m is a minor; n has not accepted terms.
insert into auth.users (id) values
  ('60000000-0000-0000-0000-00000000000a'),
  ('60000000-0000-0000-0000-00000000000b'),
  ('60000000-0000-0000-0000-00000000000c'),
  ('60000000-0000-0000-0000-00000000000d'),
  ('60000000-0000-0000-0000-00000000000e');
update public.profiles set username = 'ann', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14' where id = '60000000-0000-0000-0000-00000000000a';
update public.profiles set username = 'ben', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14' where id = '60000000-0000-0000-0000-00000000000b';
update public.profiles set username = 'cat', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14' where id = '60000000-0000-0000-0000-00000000000c';
update public.profiles set username = 'max', age_band = '13_17', terms_accepted_at = now(), terms_version = '2026-12-14' where id = '60000000-0000-0000-0000-00000000000d';
update public.profiles set username = 'ned', age_band = '18_plus' where id = '60000000-0000-0000-0000-00000000000e';

insert into public.venues (id, name, kind, location, source_name, source_id, opted_out) values
  ('61000000-0000-0000-0000-000000000001', 'The Met', 'museum', 'SRID=4326;POINT(-73.9632 40.7794)', 't', 'met', false),
  ('61000000-0000-0000-0000-000000000002', 'Opted Out', 'museum', 'SRID=4326;POINT(-73.95 40.77)', 't', 'oo', true);
insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity, image_url, image_license) values
  ('62000000-0000-0000-0000-000000000001', 't', 'a', 'Cypresses', '61000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none', 'https://img/a.jpg', 'CC0'),
  ('62000000-0000-0000-0000-000000000002', 't', 'b', 'Mummy', '61000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'human_remains', null, null),
  ('62000000-0000-0000-0000-000000000003', 't', 'c', 'Elsewhere', '61000000-0000-0000-0000-000000000002', 'SRID=4326;POINT(-73.95 40.77)', 'on_view', 'none', null, null);

-- Ben's captures: one old (shows), one fresh (held 24 h), one hidden, one sensitive, one at an opted-out venue.
insert into public.captures (id, user_id, work_id, venue_id, captured_at, captured_on, status, score, image_sha256, hide_from_activity) values
  ('63000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-00000000000b', '62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', now() - interval '3 days', current_date - 3, 'verified', 0.9, 's1', false),
  ('63000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-00000000000b', '62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', now() - interval '2 hours', current_date, 'verified', 0.9, 's2', false),
  ('63000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-00000000000b', '62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', now() - interval '3 days', current_date - 3, 'verified', 0.9, 's3', true),
  ('63000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-00000000000b', '62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000001', now() - interval '3 days', current_date - 3, 'verified', 0.9, 's4', false),
  ('63000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-00000000000b', '62000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000002', now() - interval '3 days', current_date - 3, 'verified', 0.9, 's5', false),
  ('63000000-0000-0000-0000-000000000006', '60000000-0000-0000-0000-00000000000b', '62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', now() - interval '3 days', current_date - 3, 'rejected', 0.2, 's6', false);

insert into public.blocked_terms (term) values ('badword');

set local role authenticated;

-- Tables are closed to clients.
set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000a"}';
do $$ begin
  begin perform 1 from public.follows; raise exception 'client read follows'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.blocks; raise exception 'client read blocks'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.content_reports; raise exception 'client read reports'; exception when insufficient_privilege then null; end;
  begin insert into public.follows values ('60000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-00000000000b', 'accepted');
    raise exception 'client wrote an accepted follow'; exception when insufficient_privilege then null; end;
end $$;

-- Ann asks to follow Ben: pending until Ben accepts; no activity yet.
do $$ begin
  assert public.request_follow('Ben') = 'pending', 'follow not pending';
  assert (select count(*) from public.friends_activity()) = 0, 'activity before acceptance';
  assert (select relation from public.find_user('ben')) = 'pending', 'find_user relation';
  assert (select count(*) from public.find_user('max')) = 0, 'minor is findable';
  assert (select count(*) from public.find_user('ned')) = 0, 'user without terms is findable';
  begin perform public.request_follow('max'); raise exception 'followed a minor'; exception when no_data_found then null; end;
end $$;

set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000b"}';
do $$ begin
  assert (select count(*) from public.my_connections() where kind = 'request' and username = 'ann') = 1, 'request not listed';
  perform public.respond_follow('ann', true);
end $$;

-- Ann now sees only Ben's old, visible, public, non-sensitive capture, by day and venue.
set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000a"}';
do $$
declare r record;
begin
  assert (select count(*) from public.friends_activity()) = 1, 'activity rules not applied';
  select * into r from public.friends_activity();
  assert r.capture_id = '63000000-0000-0000-0000-000000000001', 'wrong capture in activity';
  assert r.username = 'ben' and r.venue_name = 'The Met' and r.captured_on = current_date - 3, 'activity fields';
end $$;

-- The minor cannot use social at all, and cannot raise their own age band.
set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000d"}';
do $$ begin
  begin perform public.friends_activity(); raise exception 'minor read activity'; exception when insufficient_privilege then null; end;
  begin perform public.set_age_band('18_plus'); raise exception 'minor raised age band'; exception when insufficient_privilege then null; end;
end $$;

-- Ned accepts terms and can then search.
set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000e"}';
do $$ begin
  begin perform public.find_user('ann'); raise exception 'social before terms'; exception when insufficient_privilege then null; end;
  perform public.accept_terms('2026-12-14');
  assert (select count(*) from public.find_user('ann')) = 1, 'terms did not unlock social';
end $$;

-- Ben blocks Ann: the follow ends, Ann sees nothing and cannot find or follow Ben.
set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000b"}';
do $$ begin perform public.block_user('ann'); end $$;
set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000a"}';
do $$ begin
  assert (select count(*) from public.friends_activity()) = 0, 'blocked user still sees activity';
  assert (select count(*) from public.find_user('ben')) = 0, 'blocked user can find blocker';
  begin perform public.request_follow('ben'); raise exception 'blocked user followed'; exception when no_data_found then null; end;
  assert (select count(*) from public.my_connections() where username = 'ben') = 0, 'follow survived block';
end $$;

-- Reports: anyone signed in, with a daily cap; the owner is recorded for moderators.
set local request.jwt.claims = '{"sub": "60000000-0000-0000-0000-00000000000c"}';
do $$
declare i int;
begin
  begin perform public.report_content('capture', '63000000-0000-0000-0000-000000000001', 'because'); raise exception 'bad reason accepted';
    exception when check_violation then null; end;
  perform public.report_content('capture', '63000000-0000-0000-0000-000000000001', 'spam', 'test');
  perform public.report_user('ben', 'harassment');
  for i in 1..18 loop perform public.report_user('ben', 'other'); end loop;
  begin perform public.report_user('ben', 'other'); raise exception 'report cap missing'; exception when program_limit_exceeded then null; end;
end $$;

-- Text filter on usernames and exhibit titles.
do $$ begin
  begin update public.profiles set username = 'bad_word' where id = auth.uid(); raise exception 'filtered username saved';
    exception when check_violation then null; end;
  begin insert into public.exhibits (title) values ('My BADWORD trip'); raise exception 'filtered title saved';
    exception when check_violation then null; end;
  insert into public.exhibits (title) values ('The Badwordsmith collection');
end $$;

reset role;
do $$ begin
  assert (select count(*) from public.content_reports where target_user_id = '60000000-0000-0000-0000-00000000000b') = 20, 'report owner not recorded';
end $$;

rollback;
\echo 'social_test: all assertions passed'
