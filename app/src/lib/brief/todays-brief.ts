import { useEffect, useState } from 'react';

import type { DailyBrief } from '@/lib/brief/types';
import { getSupabase } from '@/lib/supabase';
import type { CopyrightStatus, DisplayStatus, ObjectKind } from '@/lib/works/types';

export type TodaysBriefRow = {
  publish_on: string;
  kind: 'quote' | 'fact';
  body: string;
  attribution: string;
  source_citation: string;
  source_url: string | null;
  work_id: string;
  work_title: string;
  artist_display: string | null;
  date_display: string | null;
  object_kind: ObjectKind;
  display_status: DisplayStatus;
  copyright_status: CopyrightStatus;
  image_url: string | null;
  image_license: string | null;
  work_source_name: string;
  work_source_url: string | null;
  venue_name: string;
  latitude: number;
  longitude: number;
};

/**
 * Maps a todays_brief() row. The database only returns approved briefs whose
 * work is public, licensed and not sensitive (RLS), so `checked` is true and
 * sensitivity is 'none'; the app still runs briefProblems() on it.
 */
export function rowToBrief(r: TodaysBriefRow): DailyBrief {
  return {
    publishOn: r.publish_on,
    city: 'nyc',
    kind: r.kind,
    body: r.body,
    attribution: r.attribution,
    sourceCitation: r.source_citation,
    sourceUrl: r.source_url,
    checked: true,
    work: {
      id: r.work_id,
      title: r.work_title,
      artist: r.artist_display,
      dateText: r.date_display,
      kind: r.object_kind,
      venueName: r.venue_name,
      holder: r.venue_name,
      location: { latitude: r.latitude, longitude: r.longitude },
      displayStatus: r.display_status,
      copyrightStatus: r.copyright_status,
      sensitivity: 'none',
      imageUrl: r.image_url,
      imageLicense: r.image_license,
      creditLine: null,
      sourceName: r.work_source_name,
      sourceUrl: r.work_source_url,
    },
  };
}

/** Today's curated brief from the database, or null (offline, none yet, or no backend). */
export function useTodaysBrief(today: string): DailyBrief | null {
  const [brief, setBrief] = useState<DailyBrief | null>(null);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc('todays_brief', { p_city: 'nyc', p_today: today });
      const row = (data as TodaysBriefRow[] | null)?.[0];
      if (alive && !error && row) setBrief(rowToBrief(row));
    })();
    return () => {
      alive = false;
    };
  }, [today]);
  return brief;
}
