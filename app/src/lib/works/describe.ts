import type { ObjectKind, PublicWork } from '@/lib/works/types';

/**
 * Plain-language lines about a work, shared by the work page and the quick view.
 * Evidence wording only: "reported on view", never "verified" or "authentic".
 */

const KIND: Record<ObjectKind, string> = {
  painting: 'Painting',
  sculpture: 'Sculpture',
  monument: 'Monument',
  installation: 'Installation',
  artifact: 'Object',
  fossil: 'Fossil',
  other: 'Work',
};

export const SENSITIVITY_CONTEXT: Record<PublicWork['sensitivity'], string | null> = {
  none: null,
  human_remains:
    'This object contains human remains. It is shown for context only: it earns no points and has no reactions or stats.',
  sacred: 'This is a sacred or ceremonial object. It is shown for context only: no points, reactions or stats.',
  contested:
    'Ownership or repatriation of this object is contested. It is shown for context only: no points, reactions or stats.',
  needs_review: 'This record is waiting for a curator to review it. No points until then.',
};

export function byline(work: Pick<PublicWork, 'artist' | 'dateText'>): string {
  return [work.artist, work.dateText].filter(Boolean).join(', ');
}

export function creditLine(work: Pick<PublicWork, 'creditLine' | 'imageLicense'>): string {
  return [work.creditLine, work.imageLicense ? `Image: ${work.imageLicense}` : null].filter(Boolean).join('. ');
}

export function displayLine(work: Pick<PublicWork, 'displayStatus' | 'venueName'>): string {
  return work.displayStatus === 'outdoor' ? `Outdoors at ${work.venueName}` : `Reported on view at ${work.venueName}`;
}

/** One or two sentences: what it is, who made it and when, and where it was last reported. */
export function workBrief(
  work: Pick<PublicWork, 'kind' | 'artist' | 'dateText' | 'displayStatus' | 'venueName'>,
): string {
  const what = KIND[work.kind] ?? 'Work';
  const maker = work.artist ? ` by ${work.artist}` : '';
  const when = work.dateText ? `, ${work.dateText}` : '';
  return `${what}${maker}${when}. ${displayLine(work)}.`;
}
