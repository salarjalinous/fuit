import { assertEquals, assertThrows } from '@std/assert';

import { isJpeg, stripJpegMetadata } from './jpeg.ts';

const seg = (marker: number, payload: number[]) => [0xff, marker, 0, payload.length + 2, ...payload];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export function fixtureJpeg(): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    ...seg(0xe0, ascii('JFIF\0')),
    ...seg(0xe1, ascii('Exif\0\0GPSLatitude40.7794')),
    ...seg(0xfe, ascii('comment')),
    ...seg(0xdb, [1, 2, 3]),
    ...seg(0xda, [9, 9]),
    0x11,
    0x22,
    0x33,
    0xff,
    0xd9,
  ]);
}

Deno.test('strips EXIF and comments, keeps JFIF, tables, and image data', () => {
  const out = stripJpegMetadata(fixtureJpeg());
  const text = new TextDecoder('latin1').decode(out);
  assertEquals(text.includes('Exif'), false);
  assertEquals(text.includes('GPS'), false);
  assertEquals(text.includes('comment'), false);
  assertEquals(text.includes('JFIF'), true);
  assertEquals(Array.from(out.slice(-5)), [0x11, 0x22, 0x33, 0xff, 0xd9]);
  assertEquals(isJpeg(out), true);
});

Deno.test('rejects non-jpeg and broken segments', () => {
  assertThrows(() => stripJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0])));
  assertThrows(() => stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0])));
});

Deno.test('drops data appended after the end-of-image marker', () => {
  const withTail = new Uint8Array([...fixtureJpeg(), 0x50, 0x4b, 0x03, 0x04]);
  assertEquals(Array.from(stripJpegMetadata(withTail).slice(-2)), [0xff, 0xd9]);
});
