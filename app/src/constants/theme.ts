/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

import { Concepts } from '@/constants/design-concepts';

/**
 * Logbook palette (chosen by Salar 2026-12-13, docs/design/visual-concepts.md).
 * Dark mode uses the Night chart surfaces with a lifted oxide accent.
 * Source of truth for values and their contrast tests: design-concepts.ts.
 */
export const Colors = {
  light: {
    text: Concepts.logbook.palette.text,
    textSecondary: Concepts.logbook.palette.textSecondary,
    background: Concepts.logbook.palette.background,
    backgroundElement: Concepts.logbook.palette.raised,
    backgroundSelected: '#E8E1D5',
    drawing: Concepts.logbook.palette.drawing,
    accent: Concepts.logbook.palette.accent,
  },
  dark: {
    text: Concepts.logbookDark.palette.text,
    textSecondary: Concepts.logbookDark.palette.textSecondary,
    background: Concepts.logbookDark.palette.background,
    backgroundElement: Concepts.logbookDark.palette.raised,
    backgroundSelected: '#2C2822',
    drawing: Concepts.logbookDark.palette.drawing,
    accent: Concepts.logbookDark.palette.accent,
  },
} as const;

/**
 * Brand typefaces, loaded in app/_layout.tsx. Display: titles, artwork titles
 * (italic) and quotes. UI: everything you tap or read in passing.
 */
export const BrandFonts = {
  display: 'EBGaramond_500Medium',
  displayRegular: 'EBGaramond_400Regular',
  displayItalic: 'EBGaramond_400Regular_Italic',
  ui: 'HankenGrotesk_400Regular',
  uiMedium: 'HankenGrotesk_500Medium',
  uiSemiBold: 'HankenGrotesk_600SemiBold',
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
