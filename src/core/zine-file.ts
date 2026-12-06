import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { manifestSchema } from './schema';
import type { ZineManifest } from './schema';

export const ZINE_MANIFEST = 'manifest.json';
export const MAX_ZINE_BYTES = 200 * 1024 * 1024;
export const MAX_ZINE_ENTRIES = 40;
export const MAX_MEDIA_BYTES = 30 * 1024 * 1024;

function isJpeg(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  );
}

export function packZine(
  manifest: ZineManifest,
  media: Record<string, Uint8Array>,
): Uint8Array {
  const clean = manifestSchema.parse(manifest);

  for (const page of Object.values(clean.pages)) {
    if (page.mediaId && !media[page.mediaId]) {
      throw new Error('A page is missing its photo.');
    }
  }

  for (const spread of Object.values(clean.spreads)) {
    if (spread?.mediaId && !media[spread.mediaId]) {
      throw new Error('A spread is missing its photo.');
    }
  }

  const files: Record<string, Uint8Array> = {
    [ZINE_MANIFEST]: strToU8(JSON.stringify(clean)),
  };

  for (const [id, bytes] of Object.entries(media)) {
    if (clean.media[id]) {
      files[`media/${id}.jpg`] = bytes;
    }
  }

  return zipSync(files, { level: 6 });
}

export function unpackZine(bytes: Uint8Array): {
  manifest: ZineManifest;
  media: Record<string, Uint8Array>;
} {
  if (bytes.byteLength > MAX_ZINE_BYTES) {
    throw new Error('That .zine is too large.');
  }

  let total = 0;
  let count = 0;
  let files: Record<string, Uint8Array>;

  try {
    files = unzipSync(bytes, {
      filter: (file) => {
        count += 1;
        total += file.originalSize;

        if (count > MAX_ZINE_ENTRIES) return false;
        if (total > MAX_ZINE_BYTES) return false;
        if (file.name === ZINE_MANIFEST) return true;
        return (
          file.name.startsWith('media/') && file.name.endsWith('.jpg')
        );
      },
    });
  } catch {
    throw new Error('That file is not a valid .zine.');
  }

  const manifestFile = files[ZINE_MANIFEST];
  if (!manifestFile) {
    throw new Error('This .zine is missing manifest.json.');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(manifestFile));
  } catch {
    throw new Error('This .zine has an invalid manifest.');
  }

  let manifest: ZineManifest;
  try {
    manifest = manifestSchema.parse(raw);
  } catch {
    throw new Error('This .zine has an invalid manifest.');
  }

  const media: Record<string, Uint8Array> = {};

  for (const id of Object.keys(manifest.media)) {
    const file = files[`media/${id}.jpg`];
    if (!file) {
      throw new Error('This .zine is missing a photo.');
    }
    if (file.byteLength > MAX_MEDIA_BYTES) {
      throw new Error('A photo in this .zine is too large.');
    }
    if (!isJpeg(file)) {
      throw new Error('This .zine contains an unsupported image.');
    }
    media[id] = file;
  }

  for (const page of Object.values(manifest.pages)) {
    if (page.mediaId && !media[page.mediaId]) {
      throw new Error('This .zine references a missing photo.');
    }
  }

  for (const spread of Object.values(manifest.spreads)) {
    if (spread?.mediaId && !media[spread.mediaId]) {
      throw new Error('This .zine references a missing photo.');
    }
  }

  return { manifest, media };
}
