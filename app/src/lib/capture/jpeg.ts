/**
 * Byte-for-byte port of `stripJpegMetadata` in supabase/functions/_shared/jpeg.ts.
 * The server hashes the stripped photo into the App Attest clientData, so the
 * app must hash exactly the same bytes. Shared vectors in
 * supabase/functions/_shared/testdata/capture-attest-vectors.json keep the two in step.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (!(bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) throw new Error('not a jpeg');
  const out: number[] = [0xff, 0xd8];
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) throw new Error('bad marker');
    const marker = bytes[i + 1];
    if (marker === 0xda) break; // start of scan: the rest is image data
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2 || i + 2 + len > bytes.length) throw new Error('bad segment length');
    const drop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!drop) for (let j = i; j < i + 2 + len; j++) out.push(bytes[j]);
    i += 2 + len;
  }
  // Keep the image data up to the last end-of-image marker; drop anything appended after it.
  let end = bytes.length;
  for (let k = bytes.length - 2; k > i; k--) {
    if (bytes[k] === 0xff && bytes[k + 1] === 0xd9) {
      end = k + 2;
      break;
    }
  }
  const result = new Uint8Array(out.length + (end - i));
  result.set(out, 0);
  result.set(bytes.subarray(i, end), out.length);
  return result;
}

export function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
