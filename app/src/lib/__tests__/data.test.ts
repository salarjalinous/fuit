import { rowToBrief } from '@/lib/brief/todays-brief';
import { briefProblems } from '@/lib/brief/eligibility';
import { cleanTitle, exhibitShareUrl, moveItem, nextPosition, rowsToItems, rowToSummary } from '@/lib/data/exhibits';
import { totalPoints, venueCounts } from '@/lib/data/logbook';
import { rowsToCaptures, toTaste } from '@/lib/data/my-captures';
import { yearFromDate } from '@/lib/data/year';

const work = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: `Work ${id}`,
  artist_display: 'Artist',
  date_display: '1889',
  object_kind: 'painting' as const,
  image_url: `https://images.metmuseum.org/${id}.jpg`,
  image_license: 'CC0',
  sensitivity: 'none' as const,
  ...over,
});

describe('yearFromDate', () => {
  it.each([
    ['1889', 1889],
    ['ca. 1662', 1662],
    ['ca. 590–580 BCE', -590],
    ['completed by 10 CE', 10],
    ['19th century', 1850],
    ['2nd century B.C.', -150],
    ['undated', null],
    [null, null],
  ])('%s -> %s', (text, year) => expect(yearFromDate(text)).toBe(year));
});

describe('rowsToCaptures', () => {
  const rows = [
    {
      id: 'c1',
      captured_on: '2026-12-10',
      works: work('w1'),
      venues: { name: 'The Met Fifth Avenue' },
      capture_notes: [{ reaction: 'moved' as const }],
    },
    { id: 'c2', captured_on: '2026-12-11', works: null, venues: null, capture_notes: null },
    {
      id: 'c3',
      captured_on: '2026-12-12',
      works: work('w3'),
      venues: null,
      capture_notes: { reaction: 'glad' as const },
    },
  ];
  const caps = rowsToCaptures(
    rows,
    new Map([
      ['c1', 40],
      ['c3', 10],
    ]),
  );

  it('drops captures whose work is no longer public', () => {
    expect(caps.map((c) => c.id)).toEqual(['c1', 'c3']);
  });
  it('reads the venue day as a local date and sums points from the ledger', () => {
    expect(caps[0].capturedOn.getDate()).toBe(10);
    expect(caps[0].points).toBe(40);
    expect(totalPoints(caps.map((c) => ({ ...c, capturedAt: c.capturedOn, work: { ...c.work } })))).toBe(50);
  });
  it('takes the field note reaction from either embed shape', () => {
    expect(caps.map((c) => c.reaction)).toEqual(['moved', 'glad']);
  });
  it('never invents a venue', () => {
    expect(caps[1].work.venueName).toBe('Venue not recorded');
  });
  it('feeds Your eye with years and venues', () => {
    expect(toTaste(caps)[0]).toMatchObject({ year: 1889, venueName: 'The Met Fifth Avenue', reaction: 'moved' });
  });
});

describe('venueCounts', () => {
  it('counts by venue, most visited first', () => {
    const c = (venueName: string) => ({
      id: venueName,
      capturedAt: new Date(),
      points: 0,
      work: { id: 'x', title: 'x', imageUrl: null, venueName },
    });
    expect(venueCounts([c('Central Park'), c('The Met'), c('The Met')])).toEqual([
      { venueName: 'The Met', count: 2 },
      { venueName: 'Central Park', count: 1 },
    ]);
  });
});

describe('exhibits', () => {
  const items = [
    { captureId: 'a', position: 0 },
    { captureId: 'b', position: 1 },
    { captureId: 'c', position: 2 },
  ];

  it('moves an item up or down and rewrites only changed positions', () => {
    expect(moveItem(items, 1, -1)).toEqual([
      { captureId: 'b', position: 0 },
      { captureId: 'a', position: 1 },
    ]);
    expect(moveItem(items, 2, 1)).toEqual([]);
    expect(moveItem(items, 0, -1)).toEqual([]);
  });

  it('closes gaps when positions were sparse', () => {
    const sparse = [
      { captureId: 'a', position: 0 },
      { captureId: 'b', position: 5 },
    ];
    expect(moveItem(sparse, 0, 1)).toEqual([
      { captureId: 'b', position: 0 },
      { captureId: 'a', position: 1 },
    ]);
  });

  it('appends after the last position', () => {
    expect(nextPosition([])).toBe(0);
    expect(nextPosition([{ position: 0 }, { position: 4 }])).toBe(5);
  });

  it('cleans titles and rejects blank or long ones', () => {
    expect(cleanTitle('  Water   and light ')).toBe('Water and light');
    expect(cleanTitle('   ')).toBeNull();
    expect(cleanTitle('x'.repeat(81))).toBeNull();
  });

  it('orders items, drops works that went off view, and picks a cover', () => {
    const rows = [
      { capture_id: 'b', position: 1, note: null, captures: { works: work('w2'), venues: { name: 'The Met' } } },
      {
        capture_id: 'a',
        position: 0,
        note: 'First',
        captures: { works: work('w1', { image_url: null }), venues: null },
      },
      { capture_id: 'gone', position: 2, note: null, captures: { works: null, venues: null } },
    ];
    expect(rowsToItems(rows).map((i) => i.captureId)).toEqual(['a', 'b']);
    const summary = rowToSummary({
      id: 'e',
      title: 'T',
      intro: null,
      visibility: 'private',
      share_token: null,
      exhibit_items: rows,
    });
    expect(summary).toMatchObject({ count: 2, coverUrl: 'https://images.metmuseum.org/w2.jpg' });
  });

  it('builds the unlisted share URL from the token only', () => {
    expect(exhibitShareUrl('abc')).toBe('https://fuit.app/e/abc');
  });
});

describe('todays_brief rows', () => {
  it('maps to an eligible brief with evidence fields', () => {
    const brief = rowToBrief({
      publish_on: '2027-01-14',
      kind: 'fact',
      body: 'A fact.',
      attribution: 'The Met',
      source_citation: 'Met catalogue entry',
      source_url: null,
      work_id: 'w1',
      work_title: 'Cypresses',
      artist_display: 'Vincent van Gogh',
      date_display: '1889',
      object_kind: 'painting',
      display_status: 'on_view',
      copyright_status: 'public_domain',
      image_url: 'https://images.metmuseum.org/x.jpg',
      image_license: 'CC0',
      work_source_name: 'The Met Open Access',
      work_source_url: null,
      venue_name: 'The Met Fifth Avenue',
      latitude: 40.78,
      longitude: -73.96,
    });
    expect(briefProblems(brief)).toEqual([]);
    expect(brief.work.location).toEqual({ latitude: 40.78, longitude: -73.96 });
  });
});

describe('social client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { socialGate, rowToActivity, groupConnections, friendlyError } = require('@/lib/social/api');
  const base = { username: 'ann', age_band: '18_plus', terms_accepted_at: '2026-12-14T00:00:00Z' };

  it('gates on username, then age, then terms', () => {
    expect(socialGate({ ...base, username: null })).toBe('needs_username');
    expect(socialGate({ ...base, age_band: null })).toBe('needs_age');
    expect(socialGate({ ...base, age_band: '13_17' })).toBe('under_18');
    expect(socialGate({ ...base, age_band: 'under_13' })).toBe('under_18');
    expect(socialGate({ ...base, terms_accepted_at: null })).toBe('needs_terms');
    expect(socialGate(base)).toBe('ready');
    expect(socialGate({ ...base, suspended_at: '2026-12-14T00:00:00Z' })).toBe('suspended');
    expect(socialGate({ ...base, suspended_at: null })).toBe('ready');
  });

  it('activity carries a day, never a time, and no unlicensed image', () => {
    const a = rowToActivity({
      capture_id: 'c',
      username: 'ben',
      captured_on: '2026-12-10',
      work_id: 'w',
      work_title: 'T',
      artist_display: null,
      image_url: 'https://x/y.jpg',
      image_license: null,
      venue_name: 'The Met',
    });
    expect([a.happenedAt.getHours(), a.happenedAt.getMinutes()]).toEqual([0, 0]);
    expect(a.happenedAt.getDate()).toBe(10);
    expect(a.workImageUrl).toBeNull();
  });

  it('groups connections', () => {
    const g = groupConnections([
      { username: 'b', kind: 'request', since: '' },
      { username: 'a', kind: 'request', since: '' },
      { username: 'c', kind: 'blocked', since: '' },
    ]);
    expect(g.requests).toEqual(['a', 'b']);
    expect(g.blocked).toEqual(['c']);
  });

  it('turns database errors into plain sentences', () => {
    expect(friendlyError('no such user')).toBe('No one by that username.');
    expect(friendlyError('something odd')).toMatch(/try again/);
  });
});

describe('declared age range', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { bandFromRange, declaredAgeRangeSupported } = require('@/lib/age/declared-range');

  it('maps ranges to bands, and only a lower bound of 18 unlocks Social', () => {
    expect(bandFromRange({ lowerBound: 18, upperBound: null })).toBe('18_plus');
    expect(bandFromRange({ lowerBound: 13, upperBound: 17 })).toBe('13_17');
    expect(bandFromRange({ lowerBound: null, upperBound: 12 })).toBe('under_13');
    expect(bandFromRange({ lowerBound: 13, upperBound: null })).toBe('13_17');
    expect(bandFromRange({ lowerBound: null, upperBound: null })).toBeNull();
  });

  it('is used only on iOS 26 and later, where it reflects the user', () => {
    expect(declaredAgeRangeSupported('ios', '26.1')).toBe(true);
    expect(declaredAgeRangeSupported('ios', '18.4')).toBe(false);
    expect(declaredAgeRangeSupported('android', 36)).toBe(false);
  });
});

describe('birth year age band', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { bandFromBirthYear } = require('@/lib/age/declared-range');
  const now = new Date(2026, 11, 14);
  it('maps years to bands and asks about the birthday in the edge years', () => {
    expect(bandFromBirthYear(1990, now, null)).toBe('18_plus');
    expect(bandFromBirthYear(2008, now, null)).toBe('ask_birthday');
    expect(bandFromBirthYear(2008, now, true)).toBe('18_plus');
    expect(bandFromBirthYear(2008, now, false)).toBe('13_17');
    expect(bandFromBirthYear(2011, now, null)).toBe('13_17');
    expect(bandFromBirthYear(2013, now, false)).toBe('under_13');
    expect(bandFromBirthYear(2018, now, null)).toBe('under_13');
    expect(bandFromBirthYear(3000, now, null)).toBeNull();
    expect(bandFromBirthYear(NaN, now, null)).toBeNull();
  });
});
