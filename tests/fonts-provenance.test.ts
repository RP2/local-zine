import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const fontsDir = path.join(repoRoot, 'public', 'fonts');
const manifestPath = path.join(fontsDir, 'manifest.json');

interface FontFaceManifest {
  id: string;
  weight: number;
  style: 'normal' | 'italic';
  fileExt: 'woff2' | 'ttf';
  files: { latin: string; latinExt?: string };
}

interface FontFamilyManifest {
  id: string;
  family: string;
  license: 'OFL-1.1' | 'Apache-2.0';
  licenseFile: string;
  copyright: string;
  sourceUrl: string;
  reservedFontName: boolean;
  source: {
    npmPackage?: string;
    npmVersion?: string;
    npmIntegrity?: string;
    githubCommit?: string;
    githubUrls?: string[];
  };
  faces: FontFaceManifest[];
}

interface FontFileManifest {
  path: string;
  sha256: string;
  bytes: number;
  fontId: string;
  subset: 'latin' | 'latin-ext' | 'full';
  weight: number;
  style: 'normal' | 'italic';
  fileExt: 'woff2' | 'ttf';
  sourceUrl: string;
  sourceIntegrity?: string;
}

interface FontManifest {
  families: FontFamilyManifest[];
  files: FontFileManifest[];
}

const rawManifest = fs.readFileSync(manifestPath, 'utf8');
const manifest = JSON.parse(rawManifest) as FontManifest;

const PLAYFAIR_COMMIT = 'fbfca6e0a39416f6b2c6c955b6591888c0f4b2b0';
const GOOGLE_FONTS_D50_COMMIT = 'd50d12f162efc7bde4ce60f64b03949c56c9f317';

const EXPECTED_FAMILIES = [
  { id: 'anton', family: 'Anton', license: 'OFL-1.1', reservedFontName: false },
  {
    id: 'archivo-black',
    family: 'Archivo Black',
    license: 'OFL-1.1',
    reservedFontName: false,
  },
  { id: 'syne', family: 'Syne', license: 'OFL-1.1', reservedFontName: false },
  {
    id: 'bricolage-grotesque',
    family: 'Bricolage Grotesque',
    license: 'OFL-1.1',
    reservedFontName: false,
  },
  {
    id: 'playfair-display',
    family: 'Playfair Display',
    license: 'OFL-1.1',
    reservedFontName: true,
  },
  {
    id: 'ibm-plex-mono',
    family: 'IBM Plex Mono',
    license: 'OFL-1.1',
    reservedFontName: true,
  },
  {
    id: 'cutive-mono',
    family: 'Cutive Mono',
    license: 'OFL-1.1',
    reservedFontName: false,
  },
  {
    id: 'special-elite',
    family: 'Special Elite',
    license: 'Apache-2.0',
    reservedFontName: false,
  },
  {
    id: 'permanent-marker',
    family: 'Permanent Marker',
    license: 'Apache-2.0',
    reservedFontName: false,
  },
  {
    id: 'rubik-spray-paint',
    family: 'Rubik Spray Paint',
    license: 'OFL-1.1',
    reservedFontName: false,
  },
] as const;

const EXPECTED_FACES: ReadonlyArray<{
  id: string;
  familyId: string;
  weight: number;
  style: 'normal' | 'italic';
  fileExt: 'woff2' | 'ttf';
  hasLatinExt: boolean;
}> = [
  {
    id: 'anton-400',
    familyId: 'anton',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
  {
    id: 'archivo-black-400',
    familyId: 'archivo-black',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
  {
    id: 'syne-400',
    familyId: 'syne',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
  {
    id: 'syne-700',
    familyId: 'syne',
    weight: 700,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
  {
    id: 'bricolage-grotesque-400',
    familyId: 'bricolage-grotesque',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
  {
    id: 'bricolage-grotesque-700',
    familyId: 'bricolage-grotesque',
    weight: 700,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
  {
    id: 'playfair-display-400',
    familyId: 'playfair-display',
    weight: 400,
    style: 'normal',
    fileExt: 'ttf',
    hasLatinExt: false,
  },
  {
    id: 'playfair-display-700',
    familyId: 'playfair-display',
    weight: 700,
    style: 'normal',
    fileExt: 'ttf',
    hasLatinExt: false,
  },
  {
    id: 'playfair-display-400-italic',
    familyId: 'playfair-display',
    weight: 400,
    style: 'italic',
    fileExt: 'ttf',
    hasLatinExt: false,
  },
  {
    id: 'ibm-plex-mono-400',
    familyId: 'ibm-plex-mono',
    weight: 400,
    style: 'normal',
    fileExt: 'ttf',
    hasLatinExt: false,
  },
  {
    id: 'ibm-plex-mono-500',
    familyId: 'ibm-plex-mono',
    weight: 500,
    style: 'normal',
    fileExt: 'ttf',
    hasLatinExt: false,
  },
  {
    id: 'cutive-mono-400',
    familyId: 'cutive-mono',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
  {
    id: 'special-elite-400',
    familyId: 'special-elite',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: false,
  },
  {
    id: 'permanent-marker-400',
    familyId: 'permanent-marker',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: false,
  },
  {
    id: 'rubik-spray-paint-400',
    familyId: 'rubik-spray-paint',
    weight: 400,
    style: 'normal',
    fileExt: 'woff2',
    hasLatinExt: true,
  },
];

const PINNED_NPM_VERSIONS: Record<string, string> = {
  anton: '6.0.1',
  'archivo-black': '6.0.0',
  syne: '6.0.0',
  'bricolage-grotesque': '6.0.1',
  'cutive-mono': '6.0.0',
  'special-elite': '6.0.0',
  'permanent-marker': '6.0.0',
  'rubik-spray-paint': '6.0.0',
};

const EXPECTED_APACHE_COPYRIGHT: Record<string, string> = {
  'special-elite':
    'Copyright (c) 2010 by Brian J. Bonislawsky DBA Astigmatic (AOETI). All rights reserved. Available under the Apache 2.0 licence. http://www.apache.org/licenses/LICENSE-2.0.html',
  'permanent-marker':
    'Copyright (c) 2010 by Font Diner, Inc. All rights reserved.',
};

const FONT_BINARY_RE = /\.(woff2|ttf|otf|woff)$/i;

function listFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full));
    } else if (entry.isFile()) {
      out.push(path.relative(fontsDir, full).split(path.sep).join('/'));
    }
  }
  return out.sort();
}

function expectSafeRelativePath(rel: unknown): asserts rel is string {
  expect(typeof rel).toBe('string');
  const p = rel as string;
  expect(p.length).toBeGreaterThan(0);
  expect(p.startsWith('/')).toBe(false);
  expect(p.endsWith('/')).toBe(false);
  expect(p.includes('\\')).toBe(false);
  expect(p.includes(':')).toBe(false);
  const segments = p.split('/');
  for (const segment of segments) {
    expect(segment).not.toBe('');
    expect(segment).not.toBe('.');
    expect(segment).not.toBe('..');
  }
  const resolved = path.resolve(fontsDir, p);
  expect(resolved.startsWith(fontsDir + path.sep)).toBe(true);
}

function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

const filesByPath = new Map(manifest.files.map((entry) => [entry.path, entry]));
const allFaces: Array<{ family: FontFamilyManifest; face: FontFaceManifest }> =
  manifest.families.flatMap((family) =>
    family.faces.map((face) => ({ family, face })),
  );

describe('bundled font manifest shape and inventory', () => {
  it('is canonical 2-space JSON with newline and expected top-level arrays', () => {
    expect(rawManifest).toBe(JSON.stringify(manifest, null, 2) + '\n');
    expect(Array.isArray(manifest.families)).toBe(true);
    expect(Array.isArray(manifest.files)).toBe(true);
  });

  it('ships exactly 10 families and 15 faces with expected ids, weights, styles, formats', () => {
    expect(manifest.families.length).toBe(10);
    expect(allFaces.length).toBe(15);

    expect(manifest.families.map((f) => f.id)).toEqual(
      EXPECTED_FAMILIES.map((f) => f.id),
    );
    for (let i = 0; i < EXPECTED_FAMILIES.length; i++) {
      const actual = manifest.families[i];
      const expected = EXPECTED_FAMILIES[i];
      expect(actual.family).toBe(expected.family);
      expect(actual.license).toBe(expected.license);
      expect(actual.reservedFontName).toBe(expected.reservedFontName);
      expect(typeof actual.licenseFile).toBe('string');
      expect(typeof actual.sourceUrl).toBe('string');
      expect(actual.sourceUrl.startsWith('https://')).toBe(true);
      expect(typeof actual.copyright).toBe('string');
    }

    expect(allFaces.map(({ face }) => face.id)).toEqual(
      EXPECTED_FACES.map((f) => f.id),
    );
    for (let i = 0; i < EXPECTED_FACES.length; i++) {
      const { family, face } = allFaces[i];
      const expected = EXPECTED_FACES[i];
      expect(family.id).toBe(expected.familyId);
      expect(face.weight).toBe(expected.weight);
      expect(Number.isInteger(face.weight)).toBe(true);
      expect(face.style).toBe(expected.style);
      expect(face.fileExt).toBe(expected.fileExt);
      expect(face.fileExt).toBe(family.reservedFontName ? 'ttf' : 'woff2');
      if (expected.hasLatinExt) {
        expect(typeof face.files.latinExt).toBe('string');
      } else {
        expect(face.files.latinExt).toBeUndefined();
      }
    }

    expect(new Set(manifest.families.map((f) => f.id)).size).toBe(10);
    expect(new Set(allFaces.map(({ face }) => face.id)).size).toBe(15);
  });

  it('records pinned npm and GitHub source metadata per family', () => {
    for (const family of manifest.families) {
      if (family.faces[0].fileExt === 'woff2') {
        expect(family.source.npmPackage).toBe(`@fontsource/${family.id}`);
        expect(family.source.npmVersion).toBe(PINNED_NPM_VERSIONS[family.id]);
        expect(family.source.npmIntegrity).toMatch(
          /^sha512-[A-Za-z0-9+/]+={0,2}$/,
        );
        expect(family.sourceUrl).toBe(
          `https://registry.npmjs.org/@fontsource/${family.id}/-/${family.id}-${family.source.npmVersion}.tgz`,
        );
      } else {
        const expectedCommit =
          family.id === 'playfair-display'
            ? PLAYFAIR_COMMIT
            : GOOGLE_FONTS_D50_COMMIT;
        expect(family.source.githubCommit).toBe(expectedCommit);
        expect(Array.isArray(family.source.githubUrls)).toBe(true);
        expect(family.source.githubUrls?.length).toBeGreaterThan(0);
        for (const url of family.source.githubUrls ?? []) {
          expect(url).toMatch(
            /^https:\/\/(raw\.githubusercontent\.com|api\.github\.com)\//,
          );
          expect(url).toContain(expectedCommit);
        }
      }
    }
  });
});

describe('bundled font licenses and copyright provenance', () => {
  for (const family of manifest.families) {
    it(`${family.id}: license text and copyright match ${family.license} (RFN=${family.reservedFontName})`, () => {
      expectSafeRelativePath(family.licenseFile);
      expect(family.licenseFile).toBe(
        `${family.id}/${family.license === 'OFL-1.1' ? 'OFL.txt' : 'LICENSE.txt'}`,
      );
      const absLicense = path.join(fontsDir, family.licenseFile);
      expect(fs.existsSync(absLicense)).toBe(true);
      expect(fs.statSync(absLicense).isFile()).toBe(true);
      const bytes = fs.readFileSync(absLicense);
      expect(bytes.byteLength).toBeGreaterThan(0);

      const text = bytes.toString('utf8');
      expect(family.copyright.startsWith('Copyright ')).toBe(true);
      expect(family.copyright.includes('\n')).toBe(false);
      expect(family.copyright.includes('\r')).toBe(false);

      if (family.license === 'Apache-2.0') {
        expect(['special-elite', 'permanent-marker']).toContain(family.id);
        expect(text).toContain('Apache License');
        expect(text).toContain('Version 2.0');
        expect(family.copyright).toBe(EXPECTED_APACHE_COPYRIGHT[family.id]);
      } else {
        expect(family.license).toBe('OFL-1.1');
        expect(text).toContain('SIL Open Font License');
        expect(text.split(/\r?\n/)).toContain(family.copyright);
      }

      if (family.reservedFontName) {
        expect(['playfair-display', 'ibm-plex-mono']).toContain(family.id);
        expect(text).toContain('Reserved Font Name');
        expect(family.copyright).toContain('Reserved Font Name');
      } else {
        expect(family.copyright.toLowerCase()).not.toContain(
          'reserved font name',
        );
      }
    });
  }
});

describe('bundled font files integrity, paths, and coverage', () => {
  it('has unique file paths and valid entry metadata', () => {
    expect(manifest.files.length).toBeGreaterThan(0);
    const paths = manifest.files.map((f) => f.path);
    expect(new Set(paths).size).toBe(paths.length);

    const faceById = new Map(allFaces.map((x) => [x.face.id, x]));
    for (const entry of manifest.files) {
      expectSafeRelativePath(entry.path);
      expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(Number.isInteger(entry.bytes)).toBe(true);
      expect(entry.bytes).toBeGreaterThan(0);
      expect(['latin', 'latin-ext', 'full']).toContain(entry.subset);
      expect(['normal', 'italic']).toContain(entry.style);
      expect(['woff2', 'ttf']).toContain(entry.fileExt);
      expect(entry.sourceUrl.startsWith('https://')).toBe(true);
      expect(typeof entry.sourceIntegrity).toBe('string');

      const owner = faceById.get(entry.fontId);
      expect(owner, `unknown fontId ${entry.fontId}`).toBeDefined();
      expect(entry.path.startsWith(`${owner?.family.id}/`)).toBe(true);
      expect(entry.path.endsWith(`.${entry.fileExt}`)).toBe(true);
      expect(entry.weight).toBe(owner?.face.weight);
      expect(entry.style).toBe(owner?.face.style);
      expect(entry.fileExt).toBe(owner?.face.fileExt);
    }
  });

  for (const entry of manifest.files) {
    it(`${entry.path}: exists, byte-exact sha256/size, and magic bytes match .${entry.fileExt}`, () => {
      expectSafeRelativePath(entry.path);
      const abs = path.join(fontsDir, entry.path);
      expect(fs.existsSync(abs)).toBe(true);
      const buf = fs.readFileSync(abs);
      expect(buf.byteLength).toBe(entry.bytes);
      expect(fs.statSync(abs).size).toBe(entry.bytes);
      expect(sha256Hex(buf)).toBe(entry.sha256);

      if (entry.fileExt === 'woff2') {
        expect(buf.toString('latin1', 0, 4)).toBe('wOF2');
      } else {
        const magicHex = buf.toString('hex', 0, 4);
        expect(
          magicHex === '00010000' || buf.toString('latin1', 0, 4) === 'true',
        ).toBe(true);
      }

      if (entry.sourceIntegrity?.startsWith('sha512-')) {
        expect(entry.fileExt).toBe('woff2');
        expect(entry.sourceIntegrity).toMatch(/^sha512-/);
      } else if (entry.sourceIntegrity?.startsWith('sha256-')) {
        expect(entry.sourceIntegrity).toBe(`sha256-${entry.sha256}`);
        expect(
          entry.sourceUrl.startsWith('https://raw.githubusercontent.com/'),
        ).toBe(true);
      } else {
        throw new Error(`Unexpected sourceIntegrity for ${entry.path}`);
      }
    });
  }

  it('links every face file to a matching top-level files entry and vice versa', () => {
    const referenceCounts = new Map<string, number>();
    for (const { family, face } of allFaces) {
      expectSafeRelativePath(face.files.latin);
      if (face.files.latinExt !== undefined) {
        expectSafeRelativePath(face.files.latinExt);
      }

      const latinEntry = filesByPath.get(face.files.latin);
      expect(latinEntry, `${face.id} latin missing`).toBeDefined();
      expect(latinEntry?.fontId).toBe(face.id);
      expect(latinEntry?.subset).toBe(
        face.fileExt === 'ttf' ? 'full' : 'latin',
      );
      referenceCounts.set(
        face.files.latin,
        (referenceCounts.get(face.files.latin) ?? 0) + 1,
      );

      if (face.files.latinExt !== undefined) {
        const extEntry = filesByPath.get(face.files.latinExt);
        expect(extEntry, `${face.id} latinExt missing`).toBeDefined();
        expect(extEntry?.fontId).toBe(face.id);
        expect(extEntry?.subset).toBe('latin-ext');
        referenceCounts.set(
          face.files.latinExt,
          (referenceCounts.get(face.files.latinExt) ?? 0) + 1,
        );
      }
      expect(family.id.length).toBeGreaterThan(0);
    }

    for (const entry of manifest.files) {
      expect(referenceCounts.get(entry.path)).toBe(1);
    }
    expect(referenceCounts.size).toBe(manifest.files.length);
  });

  it('has no unlisted font binaries or stray files in public/fonts', () => {
    const onDisk = listFilesRecursive(fontsDir);
    const fontBinariesOnDisk = onDisk.filter((p) => FONT_BINARY_RE.test(p));
    const manifestFontPaths = manifest.files
      .map((f) => f.path)
      .slice()
      .sort();
    expect(fontBinariesOnDisk).toEqual(manifestFontPaths);

    const allowedPaths = new Set<string>([
      'manifest.json',
      ...manifestFontPaths,
      ...manifest.families.map((f) => f.licenseFile),
    ]);
    for (const rel of onDisk) {
      expect(
        allowedPaths.has(rel),
        `unlisted file in public/fonts: ${rel}`,
      ).toBe(true);
    }
  });

  it('keeps total font payload and total directory bytes well under 6 MB', () => {
    const manifestBytesSum = manifest.files.reduce(
      (sum, f) => sum + f.bytes,
      0,
    );
    const onDiskTotalBytes = listFilesRecursive(fontsDir)
      .map((rel) => fs.statSync(path.join(fontsDir, rel)).size)
      .reduce((a, b) => a + b, 0);

    expect(manifestBytesSum).toBeLessThan(6_000_000);
    expect(manifestBytesSum).toBeLessThan(6 * 1024 * 1024);
    expect(onDiskTotalBytes).toBeLessThan(6_000_000);
    expect(onDiskTotalBytes).toBeLessThan(6 * 1024 * 1024);
  });
});

describe('@pdf-lib/fontkit parses every shipped font binary', () => {
  const require = createRequire(import.meta.url);
  const fontkit = require('@pdf-lib/fontkit') as {
    create: (bytes: Uint8Array) => {
      unitsPerEm: number;
      type?: string;
      familyName?: string;
    };
  };

  it('exposes fontkit.create', () => {
    expect(typeof fontkit.create).toBe('function');
  });

  it.each(manifest.files.map((entry) => [entry.path, entry] as const))(
    'parses %s with numeric unitsPerEm',
    (relPath, entry) => {
      const bytes = fs.readFileSync(path.join(fontsDir, relPath));
      expect(bytes.byteLength).toBe(entry.bytes);
      const font = fontkit.create(bytes);
      expect(font).toBeTruthy();
      expect(typeof font.unitsPerEm).toBe('number');
      expect(Number.isFinite(font.unitsPerEm)).toBe(true);
      expect(font.unitsPerEm).toBeGreaterThan(0);
    },
  );
});
