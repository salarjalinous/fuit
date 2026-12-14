// Minimal JPEG helpers. The app already re-encodes photos without EXIF; the
// server strips metadata segments again so a modified client cannot store GPS.

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/**
 * Removes APP1 to APP15 (EXIF, XMP, and vendor data) and COM segments before
 * the image data. Keeps APP0 (JFIF) and everything from SOS on unchanged.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (!isJpeg(bytes)) throw new Error('not a jpeg');
  const out: number[] = [0xff, 0xd8];
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) throw new Error('bad marker');
    const marker = bytes[i + 1];
    if (marker === 0xda) break; // start of scan: the rest is image data
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2 || i + 2 + len > bytes.length) throw new Error('bad segment length');
    const drop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!drop) { for (let j = i; j < i + 2 + len; j++) out.push(bytes[j]); }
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

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
