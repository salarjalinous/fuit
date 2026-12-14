import { shouldDismiss } from '@/components/work-quick-view';
import { workBrief } from '@/lib/works/describe';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('a long drag or a quick flick down closes the quick view; a nudge does not', () => {
  expect(shouldDismiss(200, 0.1)).toBe(true);
  expect(shouldDismiss(40, 1.4)).toBe(true);
  expect(shouldDismiss(60, 0.3)).toBe(false);
  expect(shouldDismiss(10, 2)).toBe(false);
});

it('the brief says what, who, when and where, in evidence wording', () => {
  expect(
    workBrief({
      kind: 'painting',
      artist: 'Emanuel Leutze',
      dateText: '1851',
      displayStatus: 'on_view',
      venueName: 'The Met',
    }),
  ).toBe('Painting by Emanuel Leutze, 1851. Reported on view at The Met.');
  expect(
    workBrief({ kind: 'sculpture', artist: null, dateText: null, displayStatus: 'outdoor', venueName: 'Central Park' }),
  ).toBe('Sculpture. Outdoors at Central Park.');
});
