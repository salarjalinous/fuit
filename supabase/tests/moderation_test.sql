-- Moderation: moderators only, removals stick, suspension shuts off Social and shared
-- links, every action is audited, alert claims are service role only.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('80000000-0000-0000-0000-00000000000a'),
  ('80000000-0000-0000-0000-00000000000b'),
  ('80000000-0000-0000-0000-00000000000c');
update public.profiles set username = 'amy', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14'
  where id = '80000000-0000-0000-0000-00000000000a';
update public.profiles set username = 'bob', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14'
  where id = '80000000-0000-0000-0000-00000000000b';
update public.profiles set username = 'mia', age_band = '18_plus', terms_accepted_at = now(), terms_version = '2026-12-14'
  where id = '80000000-0000-0000-0000-00000000000c';
insert into public.moderators (user_id) values ('80000000-0000-0000-0000-00000000000c');
insert into public.follows (follower_id, followee_id, status, accepted_at) values
  ('80000000-0000-0000-0000-00000000000a', '80000000-0000-0000-0000-00000000000b', 'accepted', now()),
  ('80000000-0000-0000-0000-00000000000b', '80000000-0000-0000-0000-00000000000a', 'accepted', now());

insert into public.venues (id, name, kind, location, source_name, source_id) values
  ('81000000-0000-0000-0000-000000000001', 'The Met', 'museum', 'SRID=4326;POINT(-73.9632 40.7794)', 't', 'met');
insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity) values
  ('82000000-0000-0000-0000-000000000001', 't', 'a', 'Painting', '81000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none');
insert into public.captures (id, user_id, work_id, venue_id, captured_at, captured_on, status, score, image_sha256) values
  ('83000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-00000000000b', '82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001',
    now() - interval '3 days', (now() at time zone 'America/New_York')::date - 3, 'verified', 0.9, 'm1');
insert into public.exhibits (id, user_id, title, visibility) values
  ('84000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-00000000000b', 'Bob picks', 'link');
create temp table tok as select share_token from public.exhibits where id = '84000000-0000-0000-0000-000000000001';
grant select on tok to authenticated, anon;

-- Amy reports Bob's capture and his exhibit.
set local role authenticated;
set local request.jwt.claims = '{"sub": "80000000-0000-0000-0000-00000000000a"}';
do $$ begin
  assert (select count(*) from public.friends_activity()) = 1, 'capture missing before removal';
  perform public.report_content('capture', '83000000-0000-0000-0000-000000000001', 'spam');
  perform public.report_content('exhibit', '84000000-0000-0000-0000-000000000001', 'harassment', 'rude title');
  assert not public.is_moderator(), 'amy is a moderator';
  begin perform public.mod_reports(); raise exception 'non-moderator read the inbox';
    exception when insufficient_privilege then null; end;
  begin perform public.mod_act((select gen_random_uuid()), 'dismiss'); raise exception 'non-moderator acted';
    exception when insufficient_privilege then null; end;
  begin perform public.claim_report_alerts(); raise exception 'client claimed alerts';
    exception when insufficient_privilege then null; end;
end $$;

-- Mia removes the capture. Bob cannot bring it back through hide_from_activity.
set local request.jwt.claims = '{"sub": "80000000-0000-0000-0000-00000000000c"}';
do $$
declare cap_report uuid;
begin
  assert public.is_moderator(), 'mia is not a moderator';
  assert (select count(*) from public.mod_reports()) = 2, 'inbox does not show both reports';
  assert (select preview from public.mod_reports() where target_kind = 'capture') = 'Painting', 'capture preview missing';
  assert (select reporter from public.mod_reports() where target_kind = 'exhibit') = 'amy', 'reporter name missing';
  assert (select open_reports_on_target from public.mod_reports() limit 1) = 2, 'open count on bob wrong';
  select id into cap_report from public.mod_reports() where target_kind = 'capture';
  perform public.mod_act(cap_report, 'remove_content', 'spam capture');
  assert (select count(*) from public.mod_reports('actioned')) = 1, 'report not actioned';
  assert (select removed from public.mod_reports('actioned')), 'removal not shown';
  begin perform public.mod_act(cap_report, 'nuke'); raise exception 'unknown action accepted';
    exception when invalid_parameter_value then null; end;
end $$;

set local request.jwt.claims = '{"sub": "80000000-0000-0000-0000-00000000000b"}';
update public.captures set hide_from_activity = false where id = '83000000-0000-0000-0000-000000000001';
do $$ begin
  begin update public.profiles set suspended_at = null where id = auth.uid();
    raise exception 'client wrote suspended_at'; exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims = '{"sub": "80000000-0000-0000-0000-00000000000a"}';
do $$ begin
  assert (select count(*) from public.friends_activity()) = 0, 'removed capture still in activity';
end $$;

-- Before suspension the shared link works.
set local role anon;
do $$ begin
  assert (select count(*) from public.shared_exhibit((select share_token from tok))) = 1, 'link broken before suspension';
end $$;

-- Mia suspends Bob from the exhibit report.
set local role authenticated;
set local request.jwt.claims = '{"sub": "80000000-0000-0000-0000-00000000000c"}';
do $$ begin
  perform public.mod_act((select id from public.mod_reports() where target_kind = 'exhibit'), 'suspend', 'harassment');
  assert (select count(*) from public.mod_reports()) = 0, 'inbox not empty';
  assert (select target_suspended from public.mod_reports('actioned') where target_kind = 'exhibit'), 'suspension not shown';
end $$;

set local role anon;
do $$ begin
  assert (select count(*) from public.shared_exhibit((select share_token from tok))) = 0, 'suspended owner link still works';
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub": "80000000-0000-0000-0000-00000000000b"}';
do $$ begin
  assert (select suspended_at is not null from public.profiles where id = auth.uid()), 'bob cannot see his suspension';
  begin perform public.friends_activity(); raise exception 'suspended user reached social';
    exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin
  assert (select count(*) from public.follows) = 0, 'follows survived suspension';
  assert (select array_agg(action order by id) from public.moderation_actions) = array['remove_content', 'suspend'],
    'audit trail wrong';
  assert (select moderator from public.moderation_actions limit 1) = 'mia', 'moderator name not recorded';
end $$;

-- Unsuspend brings sharing back.
set local role authenticated;
set local request.jwt.claims = '{"sub": "80000000-0000-0000-0000-00000000000c"}';
do $$ begin
  perform public.mod_act((select id from public.mod_reports('actioned') where target_kind = 'exhibit'), 'unsuspend');
end $$;
set local role anon;
do $$ begin
  assert (select count(*) from public.shared_exhibit((select share_token from tok))) = 1, 'unsuspend did not restore link';
end $$;

-- Alerts: claimed once, released on failure, claimed again.
set local role service_role;
do $$
declare ids uuid[];
begin
  select array_agg(id) into ids from public.claim_report_alerts();
  assert array_length(ids, 1) = 2, 'claim did not return both reports';
  assert (select count(*) from public.claim_report_alerts()) = 0, 'reports claimed twice';
  perform public.release_report_alerts(ids);
  assert (select count(*) from public.claim_report_alerts()) = 2, 'release did not free the claim';
end $$;

rollback;
\echo 'moderation_test: all assertions passed'
