import type { Sensitivity } from './types.ts';

/**
 * Conservative first-pass flagging for art-side rule 5 (human remains and
 * culturally sensitive objects). Keyword matching cannot decide these cases;
 * it only routes records to a human review list. When unsure, flag.
 *
 * Strong matches set a specific category. Weak matches set 'needs_review'.
 * Both carry zero points until a person reviews them.
 */
const RULES: { pattern: RegExp; sensitivity: Sensitivity; reason: string }[] = [
  { pattern: /\b(human remains|mumm(y|ies|ified)|skeleton|skull|cranium|tsantsa|shrunken head)\b/i, sensitivity: 'human_remains', reason: 'human remains keyword' },
  { pattern: /\b(hair|tooth|teeth)\b/i, sensitivity: 'needs_review', reason: 'possible human material' },
  { pattern: /\b(reliquar(y|ies)|relic)\b/i, sensitivity: 'needs_review', reason: 'reliquary may hold human remains' },
  { pattern: /\b(power figure|nkisi|minkisi|sacred bundle|medicine bundle|tjurunga|churinga|wampum)\b/i, sensitivity: 'sacred', reason: 'sacred object keyword' },
  { pattern: /\b(ceremonial|ritual|funerary|burial|grave goods?|ancestor figure|shrine)\b/i, sensitivity: 'needs_review', reason: 'ceremonial or funerary context' },
  { pattern: /\b(repatriat\w*|looted|nagpra)\b/i, sensitivity: 'contested', reason: 'repatriation keyword' },
];

const SEVERITY: Record<Sensitivity, number> = {
  none: 0, needs_review: 1, sacred: 2, contested: 2, human_remains: 3,
};

export function flagSensitivity(fields: (string | null | undefined)[]): { sensitivity: Sensitivity; reason: string | null } {
  const text = fields.filter(Boolean).join(' • ');
  let best: { sensitivity: Sensitivity; reason: string | null } = { sensitivity: 'none', reason: null };
  for (const rule of RULES) {
    if (rule.pattern.test(text) && SEVERITY[rule.sensitivity] > SEVERITY[best.sensitivity]) {
      best = { sensitivity: rule.sensitivity, reason: rule.reason };
    }
  }
  return best;
}
