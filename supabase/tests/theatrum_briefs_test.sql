-- Theatrum exhibits and daily briefs: ownership, verified-only items, link sharing
-- that leaks no photos, dates or user ids, and brief eligibility.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('50000000-0000-0000-0000-000000000001'),
  ('50000000-0000-0000-0000-000000000002');
update public.profiles set username = 'curator1', age_band = '18_plus' where id = '50000000-0000-0000-0000-000000000001';

insert into public.venues (id, name, kind, location, source_name, source_id, opted_out) values
  ('51000000-0000-0000-0000-000000000001', 'The Met', 'museum', 'SRID=4326;POINT(-73.9632 40.7794)', 't', 'met', false);

insert into public.works (id, source_name, source_id, title, venue_id, location, display_status, sensitivity, image_url, image_license) values
  ('52000000-0000-0000-0000-000000000001', 't', 'a', 'Cypresses', '51000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none', 'https://img/a.jpg', 'CC0'),
  ('52000000-0000-0000-0000-000000000002', 't', 'b', 'Gone off view', '51000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'off_view', 'none', 'https://img/b.jpg', 'CC0'),
  ('52000000-0000-0000-0000-000000000003', 't', 'c', 'Mummy', '51000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'human_remains', 'https://img/c.jpg', 'CC0'),
  ('52000000-0000-0000-0000-000000000004', 't', 'd', 'No image', '51000000-0000-0000-0000-000000000001', 'SRID=4326;POINT(-73.9632 40.7794)', 'on_view', 'none', null, null);

insert into public.captures (id, user_id, work_id, venue_id, captured_at, captured_on, status, score, image_sha256, photo_path) values
  ('53000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', now(), current_date, 'verified', 0.9, 'sha-1', 'u1/p1.jpg'),
  ('53000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000002', '51000000-0000-0000-0000-000000000001', now(), current_date, 'verified', 0.9, 'sha-2', null),
  ('53000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', now(), current_date, 'pending', 0.6, 'sha-3', null),
  ('53000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000002', '52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', now(), current_date, 'verified', 0.9, 'sha-4', null),
  ('53000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000003', '51000000-0000-0000-0000-000000000001', now(), current_date, 'verified', 0.9, 'sha-5', null);

-- Exhibits -------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "50000000-0000-0000-0000-000000000001"}';

do $$
declare ex uuid; tok text; n int;
begin
  insert into public.exhibits (title, intro) values ('Trees', 'Green things') returning id into ex;
  assert (select visibility from public.exhibits where id = ex) = 'private', 'exhibit not private by default';
  assert (select share_token from public.exhibits where id = ex) is null, 'private exhibit has a token';

  insert into public.exhibit_items (exhibit_id, capture_id, position, note) values
    (ex, '53000000-0000-0000-0000-000000000001', 0, 'Look at the brushwork'),
    (ex, '53000000-0000-0000-0000-000000000002', 1, null),
    (ex, '53000000-0000-0000-0000-000000000005', 2, null);

  begin
    insert into public.exhibit_items (exhibit_id, capture_id, position) values (ex, '53000000-0000-0000-0000-000000000003', 3);
    raise exception 'pending capture added to an exhibit';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.exhibit_items (exhibit_id, capture_id, position) values (ex, '53000000-0000-0000-0000-000000000004', 3);
    raise exception 'someone else''s capture added to an exhibit';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.exhibits set share_token = 'aaaaaaaaaaaaaaaaaaaaaaaa' where id = ex;
    raise exception 'client set a share token';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.exhibits (title) values ('   ');
    raise exception 'blank title accepted';
  exception when check_violation then null;
  end;

  -- Private: the link view returns nothing.
  assert not exists (select 1 from public.shared_exhibit((select coalesce(share_token, '') from public.exhibits where id = ex))),
    'private exhibit visible by link';

  -- Themes come from a fixed list.
  begin update public.exhibits set theme = 'neon' where id = ex; raise exception 'unknown theme accepted';
    exception when check_violation then null; end;
  update public.exhibits set theme = 'dark_gallery' where id = ex;
  update public.exhibits set visibility = 'link' where id = ex;
  select share_token into tok from public.exhibits where id = ex;
  assert length(tok) = 24, 'share token not generated';

  perform set_config('fuit.test_token', tok, true);
  perform set_config('fuit.test_exhibit', ex::text, true);
end $$;

-- Another user and an anonymous visitor.
set local request.jwt.claims = '{"sub": "50000000-0000-0000-0000-000000000002"}';
do $$
begin
  assert (select count(*) from public.exhibits) = 0, 'user sees another user''s exhibits';
  assert (select count(*) from public.exhibit_items) = 0, 'user sees another user''s exhibit items';
  begin
    insert into public.exhibit_items (exhibit_id, capture_id, position)
      values (current_setting('fuit.test_exhibit')::uuid, '53000000-0000-0000-0000-000000000004', 9);
    raise exception 'added an item to someone else''s exhibit';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set local role anon;
do $$
declare n int; works text[];
begin
  select count(*), array_agg(work_title order by item_position) into n, works
    from public.shared_exhibit(current_setting('fuit.test_token'));
  -- Off-view and sensitive works drop out; only Cypresses remains.
  assert n = 1 and works = array['Cypresses'], format('shared exhibit rows: %s %s', n, works);
  assert (select curator from public.shared_exhibit(current_setting('fuit.test_token')) limit 1) = 'curator1', 'curator name missing';
  assert (select item_note from public.shared_exhibit(current_setting('fuit.test_token')) limit 1) = 'Look at the brushwork', 'note missing';
  assert (select theme from public.shared_exhibit(current_setting('fuit.test_token')) limit 1) = 'dark_gallery', 'theme missing';
  assert not exists (select 1 from public.shared_exhibit('nottherighttokennotright')), 'wrong token returned rows';
  assert not exists (select 1 from public.shared_exhibit(null)), 'null token returned rows';
  begin
    perform 1 from public.exhibits;
    raise exception 'anon read exhibits table';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The link view's columns never include photos, dates, or user ids.
reset role;
do $$
begin
  assert not exists (
    select 1 from information_schema.routines r
    join information_schema.parameters p on p.specific_name = r.specific_name
    where r.routine_name = 'shared_exhibit' and p.parameter_mode = 'OUT'
      and p.parameter_name ~ '(photo|captured|user_id|_at$|_on$)'
  ), 'shared_exhibit exposes a photo, date, or user id';
end $$;

-- Daily briefs ---------------------------------------------------------------
insert into public.daily_briefs (city, publish_on, kind, body, attribution, source_citation, work_id, status) values
  ('nyc', '2026-12-10', 'quote', 'Old approved', 'A', 'Cite', '52000000-0000-0000-0000-000000000001', 'approved'),
  ('nyc', '2026-12-12', 'quote', 'Approved, off view', 'A', 'Cite', '52000000-0000-0000-0000-000000000002', 'approved'),
  ('nyc', '2026-12-13', 'quote', 'Draft', 'A', 'Cite', '52000000-0000-0000-0000-000000000001', 'draft'),
  ('nyc', '2026-12-11', 'fact', 'Sensitive', 'A', 'Cite', '52000000-0000-0000-0000-000000000003', 'approved'),
  ('nyc', '2026-12-09', 'fact', 'No image', 'A', 'Cite', '52000000-0000-0000-0000-000000000004', 'approved'),
  ('nyc', '2026-12-20', 'quote', 'Future', 'A', 'Cite', '52000000-0000-0000-0000-000000000001', 'approved');

do $$
begin
  begin
    insert into public.daily_briefs (publish_on, kind, body, attribution, source_citation, work_id)
      values ('2026-12-30', 'quote', 'x', 'A', '  ', '52000000-0000-0000-0000-000000000001');
    raise exception 'brief without a citation accepted';
  exception when check_violation then null;
  end;
end $$;

set local role anon;
do $$
begin
  assert (select body from public.todays_brief('nyc', '2026-12-13')) = 'Old approved',
    format('todays_brief picked %s', (select body from public.todays_brief('nyc', '2026-12-13')));
  assert (select body from public.todays_brief('nyc', '2026-12-25')) = 'Future', 'future brief not used on its day';
  assert not exists (select 1 from public.todays_brief('nyc', '2026-12-01')), 'brief before any publish date';
  assert (select count(*) from public.daily_briefs) = 2, 'clients see drafts or ineligible briefs';
end $$;

reset role;
\echo theatrum_briefs_test: all assertions passed
rollback;
