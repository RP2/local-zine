import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_FILE_BYTES,
  importPhoto,
  validatePhoto,
} from '../src/browser/media';

function photo(name: string, type: string, size = 1): File {
  return new File([new Uint8Array(size)], name, { type });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('validatePhoto', () => {
  it.each([
    ['photo.jpg', 'image/jpeg'],
    ['photo.png', 'image/png'],
    ['photo.webp', 'image/webp'],
    ['photo.heic', 'image/heic'],
    ['photo.heif', 'image/heif'],
    ['photo.heic', 'image/heic-sequence'],
    ['photo.heif', 'image/heif-sequence'],
  ])('accepts %s with MIME type %s', (name, type) => {
    expect(validatePhoto(photo(name, type))).toBeNull();
  });

  it('accepts a .heic extension when MIME type is empty', () => {
    expect(validatePhoto(photo('photo.heic', ''))).toBeNull();
  });

  it('accepts a .heif extension when MIME type is generic', () => {
    expect(
      validatePhoto(photo('photo.heif', 'application/octet-stream')),
    ).toBeNull();
  });

  it('trusts a JPEG MIME type over a .HEIC filename', () => {
    expect(validatePhoto(photo('photo.HEIC', 'image/jpeg'))).toBeNull();
  });

  it('rejects GIF files', () => {
    expect(validatePhoto(photo('photo.gif', 'image/gif'))).toBe(
      'Choose a JPEG, PNG, WebP, HEIC, or HEIF image.',
    );
  });

  it('rejects files over 30 MB', () => {
    expect(
      validatePhoto(photo('large.jpg', 'image/jpeg', MAX_FILE_BYTES + 1)),
    ).toBe('That photo is over 30 MB.');
  });

  it('accepts a file at the 30 MB boundary', () => {
    expect(
      validatePhoto(photo('large.jpg', 'image/jpeg', MAX_FILE_BYTES)),
    ).toBeNull();
  });
});

describe('importPhoto decode errors', () => {
  it('gives HEIC-specific advice when the browser cannot decode it', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockRejectedValue(new Error('unsupported')),
    );

    await expect(
      importPhoto(photo('photo.heic', 'image/heic')),
    ).rejects.toThrow('This browser cannot decode HEIC');
  });

  it('keeps the generic error for a JPEG named .HEIC', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockRejectedValue(new Error('unsupported')),
    );

    await expect(
      importPhoto(photo('photo.HEIC', 'image/jpeg')),
    ).rejects.toThrow('That image could not be decoded. Try a JPEG or PNG.');
  });
});
