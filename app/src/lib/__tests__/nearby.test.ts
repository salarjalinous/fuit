import { filterNearby, MAX_RADIUS_M } from '@/lib/works/nearby';
import { groupByPlace, placesToGeoJSON } from '@/lib/works/places';
import { SAMPLE_WORKS } from '@/lib/works/sample-works';
import { earnsPoints, type PublicWork } from '@/lib/works/types';

const MET = { latitude: 40.7794, longitude: -73.9632 };

const work = (over: Partial<PublicWork>): PublicWork => ({
  id: 'w',
  title: 'T',
  artist: null,
  dateText: null,
  kind: 'painting',
  venueName: 'V',
  location: MET,
  displayStatus: 'on_view',
  copyrightStatus: 'public_domain',
  sensitivity: 'none',
  imageUrl: null,
  imageLicense: null,
  sourceName: 'test',
  sourceUrl: null,
  ...over,
});

describe('filterNearby', () => {
  it('never returns works that are not publicly displayed', () => {
    const works = [
      work({ id: 'public' }),
      work({ id: 'private', displayStatus: 'private' }),
      work({ id: 'off', displayStatus: 'off_view' }),
      work({ id: 'unknown', displayStatus: 'unknown' }),
    ];
    expect(filterNearby(works, MET, 100).map((w) => w.id)).toEqual(['public']);
  });

  it('returns sample works near the Met sorted by distance', () => {
    const ids = filterNearby(SAMPLE_WORKS, MET, 1_000).map((w) => w.id);
    expect(ids).toContain('sample-met-temple-of-dendur');
    expect(ids).toContain('sample-cleopatras-needle');
    expect(ids).not.toContain('sample-charging-bull');
    const d = filterNearby(SAMPLE_WORKS, MET, 1_000).map((w) => w.distanceM);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
  });

  it('caps the radius', () => {
    const all = filterNearby(SAMPLE_WORKS, MET, 1_000_000);
    expect(all.every((w) => w.distanceM <= MAX_RADIUS_M)).toBe(true);
    expect(all.map((w) => w.id)).not.toContain('sample-statue-of-liberty');
  });

  it('returns nothing for an invalid center', () => {
    expect(filterNearby(SAMPLE_WORKS, { latitude: NaN, longitude: 0 })).toEqual([]);
  });
});

describe('groupByPlace', () => {
  it('puts works that share a venue point under one marker', () => {
    const places = groupByPlace(filterNearby(SAMPLE_WORKS, MET, 300));
    const met = places.find((p) => p.name === 'The Met Fifth Avenue');
    expect(met?.works.length).toBeGreaterThan(1);
    expect(new Set(met?.works.map((w) => w.venueName))).toEqual(new Set(['The Met Fifth Avenue']));
    const geo = placesToGeoJSON(places);
    expect(geo.features).toHaveLength(places.length);
    expect(geo.features[0].geometry.coordinates[0]).toBeLessThan(0); // [lng, lat]
  });
});

describe('earnsPoints', () => {
  it('withholds points for sensitive objects', () => {
    expect(earnsPoints(work({}))).toBe(true);
    for (const s of ['human_remains', 'sacred', 'contested', 'needs_review'] as const) {
      expect(earnsPoints(work({ sensitivity: s }))).toBe(false);
    }
  });
});

describe('sample catalog', () => {
  it('has unique ids, valid coordinates in NYC, and images only with a license', () => {
    const ids = new Set(SAMPLE_WORKS.map((w) => w.id));
    expect(ids.size).toBe(SAMPLE_WORKS.length);
    for (const w of SAMPLE_WORKS) {
      expect(w.location.latitude).toBeGreaterThan(40.4);
      expect(w.location.latitude).toBeLessThan(41);
      expect(w.location.longitude).toBeGreaterThan(-74.3);
      expect(w.location.longitude).toBeLessThan(-73.6);
      if (w.imageUrl) {
        expect(w.imageLicense).toMatch(/CC0/);
        expect(w.imageUrl).toMatch(/^https:\/\/images\.metmuseum\.org\//);
        expect(w.creditLine).toBeTruthy();
      }
    }
  });
});
