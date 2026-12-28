import { describe, expect, it } from 'vitest';
import { encode } from 'uqr';
import golden from './fixtures/qr-golden.json';

type Ecc = 'L' | 'M' | 'Q' | 'H';

interface GoldenPinnedCase {
  name: string;
  utf8Hex: string;
  ecc: Ecc;
  version: number;
  mask: number;
  matrix: string[];
}

interface GoldenAutoCase {
  name: string;
  utf8Hex: string;
  ecc: Ecc;
  version: number;
  mask: null;
  matrix: string[];
}

interface GoldenFixture {
  generator: string;
  decoder: string;
  border: number;
  mode: string;
  boostEcc: boolean;
  cases: GoldenPinnedCase[];
  auto: GoldenAutoCase[];
}

const fixture = golden as unknown as GoldenFixture;

function hexToBytes(hex: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
  }
  return bytes;
}

function expectFinderPattern(
  matrix: boolean[][],
  originRow: number,
  originCol: number,
): void {
  for (let dr = 0; dr < 7; dr += 1) {
    for (let dc = 0; dc < 7; dc += 1) {
      const expected =
        dr === 0 ||
        dr === 6 ||
        dc === 0 ||
        dc === 6 ||
        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
      expect(matrix[originRow + dr][originCol + dc]).toBe(expected);
    }
  }
}

function expectWellFormedQr(result: {
  version: number;
  size: number;
  data: boolean[][];
}): void {
  expect(Number.isInteger(result.version)).toBe(true);
  expect(result.version).toBeGreaterThanOrEqual(1);
  expect(result.version).toBeLessThanOrEqual(40);
  expect(result.size).toBe(17 + 4 * result.version);
  expect(Array.isArray(result.data)).toBe(true);
  expect(result.data).toHaveLength(result.size);
  for (const row of result.data) {
    expect(Array.isArray(row)).toBe(true);
    expect(row).toHaveLength(result.size);
    for (const cell of row) {
      expect(typeof cell).toBe('boolean');
    }
  }
  expectFinderPattern(result.data, 0, 0);
  expectFinderPattern(result.data, 0, result.size - 7);
  expectFinderPattern(result.data, result.size - 7, 0);
}

function expectStringMatrixWellFormed(matrix: string[], version: number): void {
  const size = 17 + 4 * version;
  expect(Number.isInteger(version)).toBe(true);
  expect(version).toBeGreaterThanOrEqual(1);
  expect(version).toBeLessThanOrEqual(40);
  expect(matrix).toHaveLength(size);
  let dark = 0;
  let light = 0;
  for (const row of matrix) {
    expect(row).toHaveLength(size);
    for (const ch of row) {
      expect(ch === '0' || ch === '1').toBe(true);
      if (ch === '1') dark += 1;
      else light += 1;
    }
  }
  expect(dark).toBeGreaterThan(size * size * 0.25);
  expect(light).toBeGreaterThan(size * size * 0.25);
}

describe('QR golden fixture integrity and provenance', () => {
  it('records independent qrcode-generator oracle, jsQR decoder, byte mode, border 0, no ECC boost', () => {
    expect(fixture.generator).toBe('qrcode-generator@1.4.4');
    expect(fixture.decoder).toBe('jsqr@1.4.0');
    expect(fixture.border).toBe(0);
    expect(fixture.mode).toBe('byte');
    expect(fixture.boostEcc).toBe(false);
  });

  it('has >=48 pinned cases covering L/M/Q/H and every mask 0..7 at least 5 times, plus >=12 auto cases', () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(48);
    expect(fixture.auto.length).toBeGreaterThanOrEqual(12);

    const eccs = new Set(fixture.cases.map((c) => c.ecc));
    for (const level of ['L', 'M', 'Q', 'H'] as const) {
      expect(eccs.has(level)).toBe(true);
    }

    for (let mask = 0; mask < 8; mask += 1) {
      const count = fixture.cases.filter((c) => c.mask === mask).length;
      expect(count).toBeGreaterThanOrEqual(5);
    }
  });

  it('every matrix is square, border-free, 0/1-only with non-trivial dark/light counts', () => {
    for (const c of fixture.cases) {
      expect(c.utf8Hex).toMatch(/^(?:[0-9a-f]{2})+$/);
      expect(Number.isInteger(c.mask)).toBe(true);
      expect(c.mask).toBeGreaterThanOrEqual(0);
      expect(c.mask).toBeLessThanOrEqual(7);
      expectStringMatrixWellFormed(c.matrix, c.version);
    }
    for (const a of fixture.auto) {
      expect(a.utf8Hex).toMatch(/^(?:[0-9a-f]{2})+$/);
      expect(a.mask).toBeNull();
      expectStringMatrixWellFormed(a.matrix, a.version);
    }
  });
});

describe('uqr bit-exact equivalence with pinned version and mask', () => {
  it.each(fixture.cases)(
    'matches qrcode-generator cell-for-cell for $name (ecc=$ecc, v=$version, mask=$mask)',
    (c) => {
      const bytes = hexToBytes(c.utf8Hex);
      const result = encode(bytes, {
        ecc: c.ecc,
        border: 0,
        boostEcc: false,
        minVersion: c.version,
        maxVersion: c.version,
        maskPattern: c.mask,
      });

      expect(result.version).toBe(c.version);
      expect(result.size).toBe(c.matrix.length);
      expect(result.maskPattern).toBe(c.mask);
      expect(result.data).toHaveLength(c.matrix.length);

      for (let y = 0; y < c.matrix.length; y += 1) {
        const row = result.data[y];
        expect(row).toHaveLength(c.matrix.length);
        for (let x = 0; x < c.matrix.length; x += 1) {
          expect(typeof row[x]).toBe('boolean');
          expect(row[x]).toBe(c.matrix[y][x] === '1');
        }
      }

      if (c.version > 1) {
        expect(() =>
          encode(bytes, {
            ecc: c.ecc,
            border: 0,
            boostEcc: false,
            minVersion: c.version - 1,
            maxVersion: c.version - 1,
            maskPattern: c.mask,
          }),
        ).toThrow();
      }
    },
  );
});

describe('uqr production auto-version/auto-mask structure and determinism', () => {
  const optionsFor = (ecc: Ecc) => ({ ecc, border: 0, boostEcc: false });

  it('returns border-0 boolean matrices with three finder patterns for auto golden payloads', () => {
    for (const a of fixture.auto) {
      const bytes = hexToBytes(a.utf8Hex);
      const first = encode(bytes, optionsFor(a.ecc));
      const second = encode(bytes, optionsFor(a.ecc));

      expectWellFormedQr(first);
      expect(second.version).toBe(first.version);
      expect(second.maskPattern).toBe(first.maskPattern);
      expect(second.data).toEqual(first.data);
    }
  });

  it('handles representative URLs, UTF-8, and alphanumeric payloads across ECC L, M, Q, H', () => {
    const payloads = [
      'https://example.com',
      'https://rileyperalta.com/zine',
      'https://example.com/search?page=2&lang=en&view=grid',
      'Café Zürich — résumé',
      '写真雑誌',
      '🎞️🎞️',
      'HELLO WORLD 123',
    ];
    for (const ecc of ['L', 'M', 'Q', 'H'] as const) {
      for (const text of payloads) {
        const bytes = Array.from(new TextEncoder().encode(text));
        const fromBytes = encode(bytes, optionsFor(ecc));
        const fromBytesAgain = encode(bytes, optionsFor(ecc));
        expectWellFormedQr(fromBytes);
        expect(fromBytesAgain.data).toEqual(fromBytes.data);
        expect(fromBytesAgain.version).toBe(fromBytes.version);

        const fromString = encode(text, optionsFor(ecc));
        expectWellFormedQr(fromString);
      }
    }
  });
});

describe('uqr byte-array contract', () => {
  it('encodes UTF-8 number[] in byte mode with border 0 and boostEcc false', () => {
    const text = 'https://example.com/ü';
    const bytes = Array.from(new TextEncoder().encode(text));
    const result = encode(bytes, { ecc: 'Q', border: 0, boostEcc: false });
    expectWellFormedQr(result);
    expect(
      encode(bytes, { ecc: 'Q', border: 0, boostEcc: false }).data,
    ).toEqual(result.data);

    // Source contract (uqr/dist/index.mjs): number[] goes through makeBytes (single byte
    // segment), whereas string runs makeSegments (numeric/alphanumeric/byte optimization).
    // 'HELLO WORLD 123' is 15 bytes -> needs v2 at ECC Q in byte mode (v1 Q holds 13 bytes),
    // but fits v1 Q in alphanumeric mode.
    const alnumBytes = Array.from(new TextEncoder().encode('HELLO WORLD 123'));
    const forcedByte = encode(alnumBytes, {
      ecc: 'Q',
      border: 0,
      boostEcc: false,
    });
    const autoMode = encode('HELLO WORLD 123', {
      ecc: 'Q',
      border: 0,
      boostEcc: false,
    });
    expect(forcedByte.version).toBe(2);
    expect(autoMode.version).toBe(1);
  });

  it('throws on Uint8Array at runtime (uqr checks Array.isArray, TypedArrays rejected)', () => {
    // Verified in uqr@0.1.3 dist/index.mjs: encode() tests Array.isArray(data); a Uint8Array
    // fails that check and encode throws Error('uqr only supports encoding string and binary
    // data, but got: object'). QrCodeGenerateData type also only allows string | number[].
    const typedBytes = new TextEncoder().encode('https://example.com/ü');
    expect(() =>
      encode(typedBytes as unknown as number[], {
        ecc: 'Q',
        border: 0,
        boostEcc: false,
      }),
    ).toThrow(/uqr only supports encoding string and binary data/);
  });
});
