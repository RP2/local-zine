import { exportFilename } from '../core/filename';
import { manifestSchema } from '../core/schema';
import type { ZineManifest } from '../core/schema';
import {
  MAX_ZINE_BYTES,
  packZine,
  unpackZine,
} from '../core/zine-file';
import type { ImportedMedia } from './media';

export interface LoadedZine {
  manifest: ZineManifest;
  media: Record<string, ImportedMedia>;
}

async function hydrate(
  manifest: ZineManifest,
  files: Record<string, Uint8Array | Blob>,
): Promise<LoadedZine> {
  const parsed = manifestSchema.parse(manifest);
  const media: Record<string, ImportedMedia> = {};

  for (const [id, source] of Object.entries(files)) {
    if (!parsed.media[id]) continue;

    const blob =
      source instanceof Blob
        ? source
        : new Blob([source.slice().buffer as ArrayBuffer], {
            type: 'image/jpeg',
          });

    try {
      const bitmap = await createImageBitmap(blob);
      media[id] = {
        id,
        blob,
        bitmap,
        width: bitmap.width,
        height: bitmap.height,
      };
      parsed.media[id] = {
        width: bitmap.width,
        height: bitmap.height,
      };
    } catch {
      // A corrupt photo is dropped; page references are cleared below.
    }
  }

  parsed.media = Object.fromEntries(
    Object.entries(parsed.media).filter(([id]) => media[id]),
  );

  for (const page of Object.values(parsed.pages)) {
    if (page.mediaId && !media[page.mediaId]) {
      page.mediaId = null;
    }
  }

  for (const spread of Object.values(parsed.spreads)) {
    if (spread?.mediaId && !media[spread.mediaId]) {
      spread.mediaId = null;
    }
  }

  return { manifest: parsed, media };
}

export async function hydrateZine(
  manifest: ZineManifest,
  files: Record<string, Uint8Array | Blob>,
): Promise<LoadedZine> {
  return hydrate(manifest, files);
}

export async function exportZine(
  manifest: ZineManifest,
  media: Record<string, ImportedMedia>,
): Promise<{ blob: Blob; filename: string }> {
  const files: Record<string, Uint8Array> = {};

  for (const [id, item] of Object.entries(media)) {
    if (manifest.media[id]) {
      files[id] = new Uint8Array(await item.blob.arrayBuffer());
    }
  }

  const bytes = packZine(manifest, files);
  return {
    blob: new Blob([bytes.slice().buffer as ArrayBuffer], {
      type: 'application/zip',
    }),
    filename: exportFilename(manifest.cover.title, 'zine'),
  };
}

export async function importZine(file: File): Promise<LoadedZine> {
  if (file.size > MAX_ZINE_BYTES) {
    throw new Error('That .zine is too large.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const opened = unpackZine(bytes);
  return hydrate(opened.manifest, opened.media);
}
