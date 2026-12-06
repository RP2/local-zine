import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PAGE_IDS, createDefaultManifest } from '../src/core/schema';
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

  it('rejects a spread whose photo is missing at pack time', () => {
    const manifest = createDefaultManifest();
    manifest.spreads['p1-p2'] = {
      mediaId: 'spread-photo',
      fit: 'cover',
      panX: 0,
      panY: 0,
      zoom: 1,
      rotation: 0,
    };
    manifest.media['spread-photo'] = { width: 600, height: 400 };

    expect(() => packZine(manifest, {})).toThrow(/spread is missing/i);
  });

  it('migrates a version 1 manifest on open', () => {
    const pages = Object.fromEntries(
      PAGE_IDS.map((id) => [
        id,
        {
          mediaId: null,
          fit: 'cover',
          panX: 0,
          panY: 0,
          caption: '',
        },
      ]),
    );
    const zip = zipSync({
      'manifest.json': strToU8(
        JSON.stringify({
          version: 1,
          paper: 'letter',
          cover: { title: 'Old zine', subtitle: '', author: '' },
          pages,
          media: {},
        }),
      ),
    });

    const opened = unpackZine(zip);

    expect(opened.manifest.version).toBe(2);
    expect(opened.manifest.cover).toMatchObject({
      title: 'Old zine',
      background: true,
    });
    expect(opened.manifest.pages.p1).toMatchObject({
      zoom: 1,
      rotation: 0,
      captionSize: 'md',
      captionBackground: true,
    });
    expect(opened.manifest.spreads['p1-p2']).toBeNull();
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
