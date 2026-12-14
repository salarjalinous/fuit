-- Profiles: one row per signed-in user (PRD section 7, approved 2026-12-13;
-- social columns approved 2026-12-13 in docs/specs/app-structure.md section 10).
-- The username is the only identity Fuit shows: in the stamp and, later, to
-- approved followers. No real names, emails, or contacts are stored here.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique
    check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  analytics_opt_out boolean not null default false,
  visibility text not null default 'private' check (visibility in ('private')),
  bio text check (char_length(bio) <= 160),
  terms_accepted_at timestamptz,
  age_band text check (age_band in ('under_13', '13_17', '18_plus'))
);

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Names nobody may take: staff-looking and confusing ones.
create table public.reserved_usernames (name text primary key);
insert into public.reserved_usernames (name) values
  ('admin'), ('administrator'), ('fuit'), ('fuithic'), ('fuit_hic'), ('support'), ('help'), ('staff'),
  ('moderator'), ('mod'), ('official'), ('team'), ('root'), ('system'), ('null'), ('undefined'),
  ('apelles'), ('theatrum'), ('kora'), ('museum'), ('the_met'), ('met'), ('moma'), ('guggenheim'), ('whitney');

create function public.reject_reserved_username() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.username is not null and exists (select 1 from public.reserved_usernames r where r.name = new.username) then
    raise exception 'username reserved' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger profiles_reserved before insert or update of username on public.profiles
  for each row execute function public.reject_reserved_username();

-- Every new auth user gets an empty profile; the app asks for a username next.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.reserved_usernames enable row level security;
revoke all on public.profiles, public.reserved_usernames from anon, authenticated;

create policy profiles_own_read on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_own_update on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select on public.profiles to authenticated;
grant update (username, analytics_opt_out, bio, terms_accepted_at) on public.profiles to authenticated;

-- Lets the app check a name before saving it, without exposing other profiles.
create function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(p_username) ~ '^[a-z0-9_]{3,20}$'
    and not exists (select 1 from public.profiles p where p.username = lower(p_username))
    and not exists (select 1 from public.reserved_usernames r where r.name = lower(p_username))
$$;
revoke all on function public.username_available(text) from public, anon;
grant execute on function public.username_available(text) to authenticated;
