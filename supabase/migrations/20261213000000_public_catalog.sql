-- Fuit public catalog v1 (DRAFT, pending founder review).
--
-- Scope: venues and works that are publicly displayed, plus the nearby-works
-- query used by the map. Deliberately excludes captures, users, and any user
-- location data: those need the location-retention decision first.
--
-- Art-side rules enforced here:
--   1. Only publicly displayed works are readable by app clients (RLS).
--      Private-collection works must never be loaded into this table's public
--      rows; if they are ever stored, they stay invisible to anon/authenticated.
--   4. Venues can opt out; their works disappear from the map.
--   5. Sensitivity defaults to 'needs_review' so nothing is gamified by accident.

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

create type public.display_status as enum ('on_view', 'outdoor', 'off_view', 'private', 'unknown');
create type public.copyright_status as enum ('public_domain', 'copyrighted', 'unknown');
create type public.sensitivity as enum ('none', 'human_remains', 'sacred', 'contested', 'needs_review');
create type public.object_kind as enum (
  'painting', 'sculpture', 'monument', 'installation', 'artifact', 'fossil', 'other'
);
create type public.photo_policy as enum ('allowed', 'no_flash', 'prohibited', 'unknown');
create type public.venue_kind as enum ('museum', 'park', 'street', 'other');

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind public.venue_kind not null,
  location extensions.geography(point, 4326) not null,
  photo_policy public.photo_policy not null default 'unknown',
  opted_out boolean not null default false,
  source_name text not null,
  source_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_name, source_id)
);

create table public.works (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_id text not null,
  source_url text,
  title text not null,
  artist_display text,
  date_display text,
  object_kind public.object_kind not null default 'other',
  venue_id uuid references public.venues (id) on delete restrict,
  gallery text,
  -- Effective location. For museum works this is the venue point (gallery-level
  -- positions come later); for public art it is the object's own point.
  location extensions.geography(point, 4326) not null,
  display_status public.display_status not null default 'unknown',
  copyright_status public.copyright_status not null default 'unknown',
  sensitivity public.sensitivity not null default 'needs_review',
  image_url text,
  image_license text,
  -- Raw source record, kept for provenance research. Internal only.
  source_record jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_name, source_id),
  -- An image may only be shown with a recorded license.
  constraint image_requires_license check (image_url is null or image_license is not null)
);

create index works_location_gix on public.works using gist (location);
create index venues_location_gix on public.venues using gist (location);
create index works_venue_idx on public.works (venue_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger venues_touch before update on public.venues
  for each row execute function public.touch_updated_at();
create trigger works_touch before update on public.works
  for each row execute function public.touch_updated_at();

-- Row-level security: app clients can read public rows only. No client writes;
-- the seed pipeline uses the service role, which bypasses RLS.
alter table public.venues enable row level security;
alter table public.works enable row level security;

create policy venues_public_read on public.venues
  for select to anon, authenticated
  using (not opted_out);

create policy works_public_read on public.works
  for select to anon, authenticated
  using (
    display_status in ('on_view', 'outdoor')
    and (
      venue_id is null
      or exists (select 1 from public.venues v where v.id = venue_id and not v.opted_out)
    )
  );

-- Column-level: hide the raw source record from clients.
revoke all on public.works from anon, authenticated;
revoke all on public.venues from anon, authenticated;
grant select (
  id, source_name, source_id, source_url, title, artist_display, date_display, object_kind,
  venue_id, gallery, location, display_status, copyright_status, sensitivity, image_url,
  image_license, created_at, updated_at
) on public.works to anon, authenticated;
grant select (id, name, kind, location, photo_policy, opted_out) on public.venues
  to anon, authenticated;

-- Nearby works for the map. SECURITY INVOKER, so RLS above still applies.
create function public.nearby_works(lat double precision, lng double precision, radius_m double precision default 1500)
returns table (
  id uuid,
  title text,
  artist_display text,
  date_display text,
  object_kind public.object_kind,
  venue_name text,
  latitude double precision,
  longitude double precision,
  display_status public.display_status,
  copyright_status public.copyright_status,
  sensitivity public.sensitivity,
  image_url text,
  image_license text,
  source_name text,
  source_url text,
  distance_m double precision
)
language sql stable security invoker set search_path = ''
as $$
  with q as (
    select
      extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography as pt,
      least(greatest(coalesce(radius_m, 1500), 0), 5000) as r
    where lat between -90 and 90 and lng between -180 and 180
  )
  select
    w.id, w.title, w.artist_display, w.date_display, w.object_kind,
    coalesce(v.name, w.title) as venue_name,
    extensions.st_y(w.location::extensions.geometry) as latitude,
    extensions.st_x(w.location::extensions.geometry) as longitude,
    w.display_status, w.copyright_status, w.sensitivity,
    w.image_url, w.image_license, w.source_name, w.source_url,
    extensions.st_distance(w.location, q.pt) as distance_m
  from q
  join public.works w on extensions.st_dwithin(w.location, q.pt, q.r)
  left join public.venues v on v.id = w.venue_id
  where w.display_status in ('on_view', 'outdoor')
  order by distance_m, w.id
  limit 500
$$;

revoke all on function public.nearby_works(double precision, double precision, double precision) from public;
grant execute on function public.nearby_works(double precision, double precision, double precision)
  to anon, authenticated;
