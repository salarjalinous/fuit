/**
 * EXIF Flash tag: bit 0 is "flash fired". The in-app camera forces flash off,
 * so this only catches a modified client or a device quirk; any flash earns
 * zero points (art-side rule 4).
 */
export function flashFired(exif: Record<string, unknown> | undefined | null): boolean {
  const v = exif?.Flash ?? (exif?.['{Exif}'] as Record<string, unknown> | undefined)?.Flash;
  return typeof v === 'number' ? (v & 1) === 1 : false;
}
