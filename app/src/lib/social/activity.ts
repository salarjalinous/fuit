import type { Sensitivity } from '@/lib/works/types';

/**
 * Client mirror of the `activity` RPC rules (spec section 7, approved
 * 2026-12-13). The server enforces these; the app filters again, the same way
 * it re-checks display status before rendering a work.
 */
export const ACTIVITY_DELAY_MS = 24 * 60 * 60 * 1000;

export type ActivityItem = {
  id: string;
  kind: 'capture' | 'exhibit' | 'streak';
  username: string;
  /** Server time of the underlying capture or event. Never shown. */
  happenedAt: Date;
  /** Venue name only. Never a coordinate or a time of day. */
  venueName: string | null;
  workId: string | null;
  workTitle: string | null;
  workArtist: string | null;
  workImageUrl: string | null;
  workSensitivity: Sensitivity | null;
  /** A shared field note, only when the user toggled "Share with friends". */
  sharedNote: string | null;
  exhibitTitle?: string;
  streakWeeks?: number;
  /** True only when the viewer is an accepted follower. */
  viewerFollows: boolean;
  blocked: boolean;
};

export function isVisibleActivity(item: ActivityItem, now: Date): boolean {
  if (item.blocked || !item.viewerFollows) return false;
  if (now.getTime() - item.happenedAt.getTime() < ACTIVITY_DELAY_MS) return false;
  if (item.kind === 'capture') {
    if (!item.workId || item.workSensitivity !== 'none') return false;
  }
  return true;
}

export function visibleActivity(items: readonly ActivityItem[], now: Date): ActivityItem[] {
  return items
    .filter((i) => isVisibleActivity(i, now))
    .sort((a, b) => b.happenedAt.getTime() - a.happenedAt.getTime());
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Day only, never a time: "Yesterday", "Thursday", "3 December". */
export function activityDay(d: Date, now: Date): string {
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff <= 1) return 'Yesterday';
  if (diff < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function activityLine(item: ActivityItem): string {
  switch (item.kind) {
    case 'capture':
      return item.venueName ? `fuit hic at ${item.venueName}` : 'fuit hic';
    case 'exhibit':
      return `Opened an exhibit, ${item.exhibitTitle ?? 'untitled'}`;
    case 'streak':
      return `${item.streakWeeks ?? 0}-week streak`;
  }
}
