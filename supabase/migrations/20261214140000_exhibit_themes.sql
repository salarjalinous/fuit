-- Theatrum room themes: the room the works hang in when an exhibit is viewed
-- (Salar's test-build notes, 2026-12-14). A fixed list, so a shared page can never
-- carry arbitrary styling. Presentation only: nothing here touches captures or location.

alter table public.exhibits add column theme text not null default 'logbook'
  check (theme in ('logbook', 'dark_gallery', 'old_masters', 'modern', 'storefront'));

grant select (theme), insert (theme), update (theme) on public.exhibits to authenticated;

-- shared_exhibit gains the theme, for the fuit.app/e/<token> page. Same rules as before:
-- suspended owners and removed exhibits stay hidden.
drop function public.shared_exhibit(text);
create function public.shared_exhibit(p_token text)
returns table (
  title text,
  intro text,
  theme text,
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
  select e.title, e.intro, e.theme, case when p.age_band = '18_plus' then p.username end, i.position, i.note,
    w.id, w.title, w.artist_display, w.date_display, w.image_url, w.image_license, v.name
  from public.exhibits e
  join public.profiles p on p.id = e.user_id and p.suspended_at is null
  left join public.exhibit_items i on i.exhibit_id = e.id
  left join public.captures c on c.id = i.capture_id and c.status = 'verified'
  left join public.works w on w.id = c.work_id
    and w.display_status in ('on_view', 'outdoor') and w.sensitivity = 'none'
  left join public.venues v on v.id = w.venue_id and not v.opted_out
  where p_token is not null and length(p_token) = 24
    and e.share_token = p_token and e.visibility = 'link'
    and not exists (select 1 from public.moderation_removals r where r.target_kind = 'exhibit' and r.target_id = e.id)
    and (i.capture_id is null or w.id is not null)
  order by i.position nulls first
$$;
revoke all on function public.shared_exhibit(text) from public;
grant execute on function public.shared_exhibit(text) to anon, authenticated;
