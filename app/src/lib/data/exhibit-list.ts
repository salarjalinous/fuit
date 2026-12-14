import { useSession } from '@/lib/auth/session';
import { useMyExhibits, type ExhibitSummary } from '@/lib/data/exhibits';
import { PREVIEW_EXHIBITS } from '@/lib/preview/data';

/** Exhibits for Capture and Profile: samples when signed out (labeled on screen), the user's own when signed in. */
export function useExhibitList(): { mode: 'sample' | 'mine' | 'loading'; exhibits: ExhibitSummary[] } {
  const session = useSession();
  const mine = useMyExhibits();
  if (session === null) {
    return {
      mode: 'sample',
      exhibits: PREVIEW_EXHIBITS.map((e) => ({
        id: e.id,
        title: e.title,
        visibility: 'private',
        count: e.count,
        coverUrl: e.cover.imageUrl,
      })),
    };
  }
  if (!mine) return { mode: 'loading', exhibits: [] };
  return { mode: 'mine', exhibits: mine };
}
