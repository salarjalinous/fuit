-- Theatrum (user exhibits, PRD 6.6) and daily briefs (app-structure spec section 3).
-- Exhibits: private by default, shareable by unlisted link (decided 2026-12-13).
-- Built only from the owner's verified captures. Shared views show catalog images
-- and metadata only: never the owner's photos, capture dates, or anything else
-- that would turn an exhibit into a location trail.

create type public.exhibit_visibility as enum ('private', 'link');

create table public.exhibits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  intro text check (intro is null or char_length(intro) <= 500),
  visibility public.exhibit_visibility not null default 'private',
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint token_matches_visibility check ((visibility = 'link') = (share_token is not null))
);
create index exhibits_user_idx on public.exhibits (user_id, updated_at desc);

create table public.exhibit_items (
  exhibit_id uuid not null references public.exhibits (id) on delete cascade,
  capture_id uuid not null references public.captures (id) on delete cascade,
  position integer not null check (position >= 0),
  note text check (note is null or char_length(note) <= 280),
  created_at timestamptz not null default now(),
  primary key (exhibit_id, capture_id)
);
create index exhibit_items_order_idx on public.exhibit_items (exhibit_id, position);

-- The share token is set and cleared by the database, never by a client.
create function public.exhibits_manage_token() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.visibility = 'link' and new.share_token is null then
    new.share_token := encode(extensions.gen_random_bytes(12), 'hex');
  elsif new.visibility = 'private' then
    new.share_token := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger exhibits_token before insert or update on public.exhibits
  for each row execute function public.exhibits_manage_token();

alter table public.exhibits enable row level security;
alter table public.exhibit_items enable row level security;
revoke all on public.exhibits, public.exhibit_items from anon, authenticated;

create policy exhibits_own_read on public.exhibits
  for select to authenticated using (user_id = (select auth.uid()));
create policy exhibits_own_insert on public.exhibits
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy exhibits_own_update on public.exhibits
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy exhibits_own_delete on public.exhibits
  for delete to authenticated using (user_id = (select auth.uid()));
grant select (id, user_id, title, intro, visibility, share_token, created_at, updated_at)
  on public.exhibits to authenticated;
grant insert (title, intro, visibility) on public.exhibits to authenticated;
grant update (title, intro, visibility) on public.exhibits to authenticated;
grant delete on public.exhibits to authenticated;

create policy items_own_read on public.exhibit_items
  for select to authenticated
  using (exists (select 1 from public.exhibits e where e.id = exhibit_id and e.user_id = (select auth.uid())));
create policy items_own_insert on public.exhibit_items
  for insert to authenticated
  with check (
    exists (select 1 from public.exhibits e where e.id = exhibit_id and e.user_id = (select auth.uid()))
    and exists (
      select 1 from public.captures c
      where c.id = capture_id and c.user_id = (select auth.uid()) and c.status = 'verified'
    )
  );
create policy items_own_update on public.exhibit_items
  for update to authenticated
  using (exists (select 1 from public.exhibits e where e.id = exhibit_id and e.user_id = (select auth.uid())))
  with check (exists (select 1 from public.exhibits e where e.id = exhibit_id and e.user_id = (select auth.uid())));
create policy items_own_delete on public.exhibit_items
  for delete to authenticated
  using (exists (select 1 from public.exhibits e where e.id = exhibit_id and e.user_id = (select auth.uid())));
grant select, delete on public.exhibit_items to authenticated;
grant insert (exhibit_id, capture_id, position, note) on public.exhibit_items to authenticated;
grant update (position, note) on public.exhibit_items to authenticated;

-- Unlisted link view. Catalog data only, works that are still publicly
-- displayed and not sensitive; no photos, no dates, no user id.
create function public.shared_exhibit(p_token text)
returns table (
  title text,
  intro text,
  curator text,
  item_position integer,
  item_note text,
  work_id uuid,
  work_title text,
  artist_display text,
  date_display text,
  image_url text,
  image_license text,
  venue_name text
)
language sql stable security definer set search_path = ''
as $$
  select e.title, e.intro, p.username, i.position, i.note,
    w.id, w.title, w.artist_display, w.date_display, w.image_url, w.image_license, v.name
  from public.exhibits e
  left join public.profiles p on p.id = e.user_id
  left join public.exhibit_items i on i.exhibit_id = e.id
  left join public.captures c on c.id = i.capture_id and c.status = 'verified'
  left join public.works w on w.id = c.work_id
    and w.display_status in ('on_view', 'outdoor') and w.sensitivity = 'none'
  left join public.venues v on v.id = w.venue_id and not v.opted_out
  where p_token is not null and length(p_token) = 24
    and e.share_token = p_token and e.visibility = 'link'
    and (i.capture_id is null or w.id is not null)
  order by i.position nulls first
$$;
revoke all on function public.shared_exhibit(text) from public;
grant execute on function public.shared_exhibit(text) to anon, authenticated;

-- Daily briefs -----------------------------------------------------------------
-- 60 hand-checked briefs for launch, drafted by provenance-researcher and
-- approved by chief-curator. Clients only ever see approved briefs whose work
-- is publicly displayed, licensed, and not sensitive.

create table public.daily_briefs (
  id uuid primary key default gen_random_uuid(),
  city text not null default 'nyc',
  publish_on date not null,
  kind text not null check (kind in ('quote', 'fact')),
  body text not null check (char_length(body) between 1 and 400),
  attribution text not null,
  source_citation text not null check (char_length(btrim(source_citation)) > 0),
  source_url text,
  work_id uuid not null references public.works (id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  created_at timestamptz not null default now(),
  unique (city, publish_on)
);

alter table public.daily_briefs enable row level security;
revoke all on public.daily_briefs from anon, authenticated;
create policy briefs_public_read on public.daily_briefs
  for select to anon, authenticated
  using (
    status = 'approved'
    and exists (
      select 1 from public.works w
      where w.id = work_id
        and w.display_status in ('on_view', 'outdoor')
        and w.sensitivity = 'none'
        and w.image_url is not null and w.image_license is not null
    )
  );
grant select (id, city, publish_on, kind, body, attribution, source_citation, source_url, work_id)
  on public.daily_briefs to anon, authenticated;

-- Today's brief, or the most recent eligible one before it (spec section 11).
-- Security invoker: the RLS policies above decide what is eligible.
create function public.todays_brief(p_city text, p_today date)
returns table (
  publish_on date,
  kind text,
  body text,
  attribution text,
  source_citation text,
  source_url text,
  work_id uuid,
  work_title text,
  artist_display text,
  date_display text,
  object_kind public.object_kind,
  display_status public.display_status,
  copyright_status public.copyright_status,
  image_url text,
  image_license text,
  work_source_name text,
  work_source_url text,
  venue_name text,
  latitude double precision,
  longitude double precision
)
language sql stable security invoker set search_path = ''
as $$
  select b.publish_on, b.kind, b.body, b.attribution, b.source_citation, b.source_url,
    w.id, w.title, w.artist_display, w.date_display, w.object_kind, w.display_status,
    w.copyright_status, w.image_url, w.image_license, w.source_name, w.source_url,
    coalesce(v.name, w.title),
    extensions.st_y(w.location::extensions.geometry),
    extensions.st_x(w.location::extensions.geometry)
  from public.daily_briefs b
  join public.works w on w.id = b.work_id
  left join public.venues v on v.id = w.venue_id
  where b.city = p_city and b.publish_on <= p_today
  order by b.publish_on desc
  limit 1
$$;
revoke all on function public.todays_brief(text, date) from public;
grant execute on function public.todays_brief(text, date) to anon, authenticated;
