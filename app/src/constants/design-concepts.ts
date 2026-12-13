/**
 * Visual concept palettes from docs/design/visual-concepts.md.
 * Salar chose Logbook (light) with Logbook dark on 2026-12-13. Those two palettes
 * move into theme.ts next; Night chart and Strata stay here for reference.
 *
 * Roles:
 * - background: flat screen ground. raised: tappable surfaces, sheets, tab bar.
 * - text: titles and body. textSecondary: captions, metadata.
 * - drawing: line art and decorative strokes only. Never text, never the only state cue.
 * - accent: the stamp, the active tab, links, selected states.
 */

export type ConceptPalette = {
  background: string;
  raised: string;
  text: string;
  textSecondary: string;
  drawing: string;
  accent: string;
};

export type Concept = {
  name: string;
  displayFont: string;
  uiFont: string;
  palette: ConceptPalette;
};

export const Concepts = {
  /** A. Chosen. Field journal: paper, ink, oxide red. */
  logbook: {
    name: 'Logbook',
    displayFont: 'EB Garamond',
    uiFont: 'Hanken Grotesk',
    palette: {
      background: '#F3EEE5',
      raised: '#FBF8F2',
      text: '#241F1B',
      textSecondary: '#5E554C',
      drawing: '#8F8273',
      accent: '#9A3B22',
    },
  },
  /** Proposed dark mode for Logbook: Night chart surfaces with a lifted oxide. */
  logbookDark: {
    name: 'Logbook dark',
    displayFont: 'EB Garamond',
    uiFont: 'Hanken Grotesk',
    palette: {
      background: '#14120F',
      raised: '#211E19',
      text: '#ECE5D7',
      textSecondary: '#A39A8B',
      drawing: '#CFC6B5',
      accent: '#D27A5C',
    },
  },
  /** B. Celestial atlas at night: near black, bone, brass. */
  night: {
    name: 'Night chart',
    displayFont: 'Libre Caslon Text',
    uiFont: 'Work Sans',
    palette: {
      background: '#14120F',
      raised: '#211E19',
      text: '#ECE5D7',
      textSecondary: '#A39A8B',
      drawing: '#CFC6B5',
      accent: '#C8A15A',
    },
  },
  /** C. Excavation in layers: sand, umber, lapis blue. */
  strata: {
    name: 'Strata',
    displayFont: 'Alegreya',
    uiFont: 'Alegreya Sans',
    palette: {
      background: '#E6DCCB',
      raised: '#EFE8DC',
      text: '#33281F',
      textSecondary: '#66574A',
      drawing: '#8A7663',
      accent: '#2C4775',
    },
  },
} as const satisfies Record<string, Concept>;
