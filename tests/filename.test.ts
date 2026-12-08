import { describe, expect, it } from 'vitest';
import { exportFilename, slugify } from '../src/core/filename';

describe('filename', () => {
  it('slugs a title', () => {
    expect(slugify('Summer Nights!')).toBe('summer-nights');
    expect(slugify('  Café déjà vu  ')).toBe('cafe-deja-vu');
    expect(slugify('one---two')).toBe('one-two');
  });

  it('falls back for an empty slug', () => {
    expect(slugify('***')).toBe('');
    expect(exportFilename('***', 'jpg', new Date('2026-12-04T00:00:00Z'))).toBe(
      'local-zine-2026-12-04.jpg',
    );
  });

  it('builds a dated filename', () => {
    const date = new Date('2026-12-04T12:00:00Z');
    expect(exportFilename('Summer Nights', 'pdf', date)).toBe(
      'summer-nights-2026-12-04.pdf',
    );
  });
});
