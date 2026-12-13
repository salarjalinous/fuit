import { Concepts } from '@/constants/design-concepts';
import { contrastRatio, luminance } from '@/lib/color/contrast';

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });

  it('is 1 for identical colors and symmetric', () => {
    expect(contrastRatio('#9A3B22', '#9A3B22')).toBe(1);
    expect(contrastRatio('#241F1B', '#F3EEE5')).toBe(contrastRatio('#F3EEE5', '#241F1B'));
  });

  it('rejects malformed colors', () => {
    expect(() => luminance('red')).toThrow();
    expect(() => luminance('#FFF')).toThrow();
  });
});

describe.each(Object.entries(Concepts))('%s palette meets WCAG 2.2 AA', (_key, concept) => {
  const p = concept.palette;
  const grounds = { background: p.background, raised: p.raised };

  it.each(Object.entries(grounds))('text roles reach 4.5:1 on %s', (_g, ground) => {
    expect(contrastRatio(p.text, ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.textSecondary, ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.accent, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('line art reaches 3:1 as a non-text graphic', () => {
    expect(contrastRatio(p.drawing, p.background)).toBeGreaterThanOrEqual(3);
  });
});
