/**
 * Best-effort year from a catalog date string, for "Your eye" centuries.
 * "1889" -> 1889, "ca. 1662" -> 1662, "ca. 590–580 BCE" -> -590,
 * "completed by 10 CE" -> 10, "19th century" -> 1850. Unknown -> null.
 */
export function yearFromDate(text: string | null | undefined): number | null {
  if (!text) return null;
  const bce = /\b(B\.?C\.?E?|BCE)\b/i.test(text);
  const century = text.match(/(\d{1,2})(st|nd|rd|th)\s+century/i);
  if (century) {
    const mid = (Number(century[1]) - 1) * 100 + 50;
    return bce ? -mid : mid;
  }
  const m = text.match(/\d{1,4}/);
  if (!m) return null;
  const n = Number(m[0]);
  return bce ? -n : n;
}
