-- Grants guard: what the client roles (anon, authenticated) can reach at all.
-- scripts/test-db.sh grants new objects to the client roles by default, like hosted
-- Supabase, so a migration that forgets a revoke fails here.
-- Run after migrations, as a superuser. Fails (raises) on the first broken rule.
\set ON_ERROR_STOP on
begin;

do $$
declare got text; t text;
begin
  -- Security definer functions a signed-out client may call. Trigger functions are left
  -- out: Postgres refuses to call them outside a trigger.
  select coalesce(string_agg(p.proname, ',' order by p.proname), '') into got
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'execute');
  assert got = 'shared_exhibit', format('anon can call security definer functions: %s', got);

  -- Security definer functions a signed-in client may call. Each acts only as auth.uid().
  -- Adding one here is a reviewed decision; the capture functions stay service role only.
  select coalesce(string_agg(p.proname, ',' order by p.proname), '') into got
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('authenticated', p.oid, 'execute');
  assert got = 'accept_terms,block_user,end_follow,find_user,friends_activity,is_moderator,mod_act,mod_reports,'
    'my_connections,report_content,report_user,request_follow,respond_follow,set_age_band,shared_exhibit,'
    'unblock_user,username_available',
    format('authenticated can call security definer functions: %s', got);

  -- Every security definer function pins its search_path.
  select coalesce(string_agg(p.proname, ',' order by p.proname), '') into got
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  assert got = '', format('security definer functions without search_path: %s', got);

  -- Service-only tables: no client privilege of any kind, on the table or any column.
  foreach t in array array['capture_location', 'capture_sessions', 'device_attest_keys', 'work_embeddings',
                           'provenance_events', 'review_queue', 'moderators', 'moderation_removals',
                           'content_reports', 'moderation_actions', 'capture_fingerprints'] loop
    assert not has_table_privilege('anon', format('public.%I', t), 'select, insert, update, delete, truncate, references, trigger')
      and not has_table_privilege('authenticated', format('public.%I', t), 'select, insert, update, delete, truncate, references, trigger')
      and not has_any_column_privilege('anon', format('public.%I', t), 'select, insert, update, references')
      and not has_any_column_privilege('authenticated', format('public.%I', t), 'select, insert, update, references'),
      format('a client role has privileges on %s', t);
  end loop;

  -- Captures: signed-out clients get nothing; signed-in clients never write rows directly.
  assert not has_any_column_privilege('anon', 'public.captures', 'select, insert, update'), 'anon can touch captures';
  assert not has_table_privilege('authenticated', 'public.captures', 'insert, delete, truncate'),
    'authenticated can insert or delete captures';
  assert not has_any_column_privilege('authenticated', 'public.captures', 'insert'),
    'authenticated can insert capture columns';
  assert not has_column_privilege('authenticated', 'public.captures', 'signals', 'select'),
    'authenticated can read capture signals';
  assert not has_column_privilege('authenticated', 'public.captures', 'image_sha256', 'select'),
    'authenticated can read image hashes';
end $$;

\echo 'grants_test: all assertions passed'
rollback;
