import { Concepts } from '@/constants/design-concepts';
import { Colors } from '@/constants/theme';
import { contrastRatio } from '@/lib/color/contrast';

// babel-jest hoists this above the imports; theme.ts pulls in a CSS file.
jest.mock('@/global.css', () => ({}));

describe('app theme uses the chosen Logbook direction', () => {
  it('light mode is the Logbook palette', () => {
    expect(Colors.light.background).toBe(Concepts.logbook.palette.background);
    expect(Colors.light.accent).toBe(Concepts.logbook.palette.accent);
  });

  it('dark mode is the Logbook dark palette', () => {
    expect(Colors.dark.background).toBe(Concepts.logbookDark.palette.background);
    expect(Colors.dark.accent).toBe(Concepts.logbookDark.palette.accent);
  });

  it.each(['light', 'dark'] as const)('%s text on selected surfaces stays readable', (mode) => {
    const c = Colors[mode];
    expect(contrastRatio(c.text, c.backgroundSelected)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.textSecondary, c.backgroundSelected)).toBeGreaterThanOrEqual(4.5);
  });
});
