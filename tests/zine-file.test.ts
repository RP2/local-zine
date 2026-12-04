import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createDefaultManifest } from '../src/core/schema';
import {
  packZine,
  unpackZine,
} from '../src/core/zine-file';

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0x00]);

function manifestWithPhoto() {
  const manifest = createDefaultManifest('letter');
  manifest.pages.p1.mediaId = 'photo-1';
  manifest.media['photo-1'] = { width: 600, height: 400 };
  return manifest;
}

describe('.zine file', () => {
  it('round-trips a manifest and its photos', () => {
    const manifest = manifestWithPhoto();
    const zip = packZine(manifest, { 'photo-1': JPEG });
    const opened = unpackZine(zip);

    expect(opened.manifest).toEqual(manifest);
    expect(opened.media['photo-1']).toEqual(JPEG);
  });

  it('rejects a page whose photo is missing at pack time', () => {
    const manifest = manifestWithPhoto();
    expect(() => packZine(manifest, {})).toThrow(/missing its photo/i);
  });

  it('rejects a zip without a manifest', () => {
    const zip = zipSync({ 'other.txt': strToU8('hello') });
    expect(() => unpackZine(zip)).toThrow(/manifest/i);
  });

  it('rejects invalid manifest JSON', () => {
    const zip = zipSync({
      'manifest.json': strToU8('{not json'),
    });
    expect(() => unpackZine(zip)).toThrow(/invalid manifest/i);
  });

  it('rejects non-JPEG media', () => {
    const manifest = manifestWithPhoto();
    const zip = zipSync({
      'manifest.json': strToU8(JSON.stringify(manifest)),
      'media/photo-1.jpg': strToU8('<html></html>'),
    });
    expect(() => unpackZine(zip)).toThrow(/unsupported image/i);
  });

  it('rejects unsafe media ids through the schema', () => {
    const manifest = manifestWithPhoto();
    manifest.media = {
      '../evil': { width: 1, height: 1 },
    } as typeof manifest.media;

    const zip = zipSync({
      'manifest.json': strToU8(JSON.stringify(manifest)),
    });

    expect(() => unpackZine(zip)).toThrow(/invalid manifest/i);
  });
});
