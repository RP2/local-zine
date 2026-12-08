export const MAX_FILE_BYTES = 30 * 1024 * 1024;
export const MAX_EDGE_PX = 2000;
export const ACCEPTED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
] as const;

const GENERIC_MIME_TYPES = new Set(['', 'application/octet-stream']);

export interface ImportedMedia {
  id: string;
  blob: Blob;
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

function isHeic(file: File): boolean {
  const type = file.type.toLowerCase();
  if (type.startsWith('image/heic') || type.startsWith('image/heif')) {
    return true;
  }
  if (!GENERIC_MIME_TYPES.has(type)) return false;
  return /\.(heic|heif)$/i.test(file.name);
}

function isAccepted(file: File): boolean {
  const type = file.type.toLowerCase();
  if ((ACCEPTED_TYPES as readonly string[]).includes(type)) return true;
  return (
    GENERIC_MIME_TYPES.has(type) &&
    /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
  );
}

export function validatePhoto(file: File): string | null {
  if (!isAccepted(file)) {
    return 'Choose a JPEG, PNG, WebP, HEIC, or HEIF image.';
  }
  if (file.size > MAX_FILE_BYTES) {
    return `That photo is over ${MAX_FILE_BYTES / 1024 / 1024} MB.`;
  }
  return null;
}

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, {
      imageOrientation: 'from-image',
    });
  } catch {
    try {
      return await createImageBitmap(file);
    } catch {
      throw new Error(
        isHeic(file)
          ? 'This browser cannot decode HEIC. On iPhone, pick from Photos so iOS converts it to JPEG. Otherwise, export a JPEG or PNG.'
          : 'That image could not be decoded. Try a JPEG or PNG.',
      );
    }
  }
}

/**
 * Decode, honour orientation, downscale, and re-encode to strip metadata.
 * The returned blob is the source of truth for persistence later.
 */
export async function importPhoto(file: File): Promise<ImportedMedia> {
  const problem = validatePhoto(file);
  if (problem) throw new Error(problem);

  const source = await decode(file);
  const scale = Math.min(
    1,
    MAX_EDGE_PX / Math.max(source.width, source.height),
  );
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    source.close();
    throw new Error('Canvas is not available.');
  }

  // Flatten transparency onto paper white.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  source.close();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.9);
  });
  if (!blob) throw new Error('Could not re-encode the photo.');

  const bitmap = await createImageBitmap(blob);
  const id =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `photo-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return { id, blob, bitmap, width, height };
}
