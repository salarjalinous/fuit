import type { DailyBrief } from '@/lib/brief/types';

/**
 * Bundled brief shown when the daily_briefs table has nothing for today or the
 * app is offline (spec section 3). Until T3 lands the 60 curated briefs, this
 * is the only one.
 *
 * Quote: Van Gogh to Theo, Saint-Rémy, 25 June 1889 (letter 783). The French,
 * checked against vangoghletters.org: "Les cyprès me preoccupent toujours ...
 * C'est beau comme lignes et comme proportions, comme une obelisque egyptienne."
 * English is our close translation; chief-curator to confirm before launch.
 * Work: Met 437980, Gallery 825, Open Access (CC0), checked 2026-12-13.
 */
export const FALLBACK_BRIEF: DailyBrief = {
  publishOn: '2026-12-13',
  city: 'nyc',
  kind: 'quote',
  body: 'The cypresses are always on my mind. They are beautiful in line and proportion, like an Egyptian obelisk.',
  attribution: 'Van Gogh, letter to his brother Theo, June 1889, the month he painted this',
  sourceCitation: 'Letter 783, Saint-Rémy, 25 June 1889, Van Gogh Museum and Huygens ING',
  sourceUrl: 'https://vangoghletters.org/vg/letters/let783/letter.html',
  checked: false,
  work: {
    id: 'met-437980',
    title: 'Cypresses',
    artist: 'Vincent van Gogh',
    dateText: '1889',
    kind: 'painting',
    venueName: 'The Met Fifth Avenue',
    holder: 'The Metropolitan Museum of Art',
    location: { latitude: 40.7794, longitude: -73.9632 },
    displayStatus: 'on_view',
    copyrightStatus: 'public_domain',
    sensitivity: 'none',
    imageUrl: 'https://images.metmuseum.org/CRDImages/ep/web-large/DP130999.jpg',
    imageLicense: 'CC0, Met Open Access',
    creditLine: 'Rogers Fund, 1949',
    sourceName: 'The Met Open Access',
    sourceUrl: 'https://www.metmuseum.org/art/collection/search/437980',
  },
};
