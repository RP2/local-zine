/**
 * Dev-only maintainer script that vendors the Pack A static font binaries,
 * their upstream license texts, and public/fonts/manifest.json provenance.
 *
 * Reproduction command (run manually from repo root; never part of build/test/runtime):
 *
 *   node scripts/fetch-bundled-fonts.mjs
 *
 * Downloads land in /tmp/opencode/font-cache and are unpacked with system `tar -xzf`.
 * Nothing is installed into node_modules and no package manager is invoked.
 * Only direct HTTPS fetch from registry.npmjs.org, api.github.com, and
 * raw.githubusercontent.com is permitted; tarballs must match pinned npm sha512
 * integrity AND live registry dist.integrity before extraction. Extraction is
 * preceded by a `tar -tzf` member-name check rejecting absolute or `..` paths.
 *
 * Pinned sources and integrity facts (verified against npm registry and
 * google/fonts commits on 2026-12-27 / 2026-12-28):
 *
 * Non-RFN Fontsource static WOFF2 (latin + latin-ext both present in packages):
 * - @fontsource/anton@6.0.1 sha512-Q4ARCWar+8SAZU9pR9jDArUT/jvcDAvuZdZc9BcHxGLscmwXAFpMdpivMuQ9eA/sFTdXKPLs6mbZA3HGMhDrcA== (OFL-1.1)
 * - @fontsource/archivo-black@6.0.0 sha512-cdJsNTgvP6RExNDE3mAhrbZ4sGH6a4ohMViL/AOSGJZdeph7xAAyjRkNthtAR2NRvAhhxnPDa8Mv9hJZe6UxTA== (OFL-1.1)
 * - @fontsource/syne@6.0.0 sha512-sun/M+dGil8YI9FEQ3ET6IfZsgoUXnzQQyeQQu0WKdaWG0r9vqQ+i7x2x0rdl6qfa8KBWTZj7jsbmQqCA9Y1pA== (OFL-1.1)
 * - @fontsource/bricolage-grotesque@6.0.1 sha512-1TgYdnajtn9+3VNqgBfjPYEidg1ZZ0UK+uw1dO3ZqXp8OjJgv6v9s/qRafZItevbvZb+pt6025lAjUdBAho4Lg== (OFL-1.1)
 * - @fontsource/cutive-mono@6.0.0 sha512-qsSGKOiacX6JvH+UFZvrOrC4FxhoDPyLD38WEfU9PUtEwPFKHzFUJtzFKnNBpZXkjnsKkWgL8lXgvUH4vR8YuA== (OFL-1.1)
 * - @fontsource/rubik-spray-paint@6.0.0 sha512-ZjFYCzPAYZAsKbJuIx4AyQ9X6yR+bXfadgYZ01sI5LRz1fBRogtos9KNezluMekhbTh9Y0/UpHbBuiNMVge6jQ== (OFL-1.1)
 *
 * Apache-2.0 Fontsource static WOFF2 (latin only; no latin-ext subset in package):
 * - @fontsource/special-elite@6.0.0 sha512-zM5+OO+f9zuxMZytiAk1fw0y+te/p+6Og3bQiYke7uu0MPTk6tLYgWmz/O/m+3Mta4QBPNC/l31uWikzIzueMg==
 * - @fontsource/permanent-marker@6.0.0 sha512-2meK1nC2V1ibe1adZoaxQMtqJkQbJ/QdUjUEyq+l2vRwbm7jKfNUWmhqfjuiWgS0JPsiqZ7lZvdHG0aQPwQdFQ==
 * Fontsource LICENSE for both is bare Apache-2.0 without a copyright notice, so
 * LICENSE.txt and the copyright line come from google/fonts commit
 * d50d12f162efc7bde4ce60f64b03949c56c9f317 (`apache/specialelite/LICENSE.txt` and
 * `METADATA.pb`, `apache/permanentmarker/LICENSE.txt` and `METADATA.pb`).
 *
 * Reserved Font Name OFL families ship unmodified upstream static TTFs (subsetting
 * or re-formatting would create Modified Versions barred from using the RFN):
 * - Playfair Display (RFN "Playfair Display", OFL-1.1): google/fonts commit
 *   fbfca6e0a39416f6b2c6c955b6591888c0f4b2b0, static/ directory filenames
 *   discovered via api.github.com contents API (Regular 400 normal, Bold 700
 *   normal, Italic 400 italic), plus ofl/playfairdisplay/OFL.txt.
 * - IBM Plex Mono (RFN "Plex", OFL-1.1): google/fonts commit
 *   d50d12f162efc7bde4ce60f64b03949c56c9f317, IBMPlexMono-Regular.ttf (135580 B),
 *   IBMPlexMono-Medium.ttf (136704 B), ofl/ibmplexmono/OFL.txt.
 *
 * Path convention in manifest.json: every `path`, `licenseFile`, `files.latin`,
 * and `files.latinExt` value is a POSIX path relative to `public/fonts/` (public
 * URL is `/fonts/` + path). `files[].sourceIntegrity` hashes the bytes fetched
 * from `files[].sourceUrl` (npm sha512 tarball SRI for WOFF2, `sha256-<hex>` for
 * raw GitHub files), while `files[].sha256` hashes the shipped file itself.
 * Output ordering is fixed (never locale-dependent) and JSON is 2-space + LF, so
 * repeated runs produce byte-identical outputs.
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'fonts');
const CACHE_DIR = '/tmp/opencode/font-cache';
const ALLOWED_HOSTS = new Set([
  'registry.npmjs.org',
  'api.github.com',
  'raw.githubusercontent.com',
]);
const USER_AGENT = 'local-zine-font-provenance-fetcher';

const PLAYFAIR_COMMIT = 'fbfca6e0a39416f6b2c6c955b6591888c0f4b2b0';
const GOOGLE_FONTS_D50_COMMIT = 'd50d12f162efc7bde4ce60f64b03949c56c9f317';

const FAMILY_SPECS = [
  {
    kind: 'npm-ofl',
    id: 'anton',
    family: 'Anton',
    npmVersion: '6.0.1',
    npmIntegrity:
      'sha512-Q4ARCWar+8SAZU9pR9jDArUT/jvcDAvuZdZc9BcHxGLscmwXAFpMdpivMuQ9eA/sFTdXKPLs6mbZA3HGMhDrcA==',
    faces: [{ weight: 400, style: 'normal', id: 'anton-400' }],
  },
  {
    kind: 'npm-ofl',
    id: 'archivo-black',
    family: 'Archivo Black',
    npmVersion: '6.0.0',
    npmIntegrity:
      'sha512-cdJsNTgvP6RExNDE3mAhrbZ4sGH6a4ohMViL/AOSGJZdeph7xAAyjRkNthtAR2NRvAhhxnPDa8Mv9hJZe6UxTA==',
    faces: [{ weight: 400, style: 'normal', id: 'archivo-black-400' }],
  },
  {
    kind: 'npm-ofl',
    id: 'syne',
    family: 'Syne',
    npmVersion: '6.0.0',
    npmIntegrity:
      'sha512-sun/M+dGil8YI9FEQ3ET6IfZsgoUXnzQQyeQQu0WKdaWG0r9vqQ+i7x2x0rdl6qfa8KBWTZj7jsbmQqCA9Y1pA==',
    faces: [
      { weight: 400, style: 'normal', id: 'syne-400' },
      { weight: 700, style: 'normal', id: 'syne-700' },
    ],
  },
  {
    kind: 'npm-ofl',
    id: 'bricolage-grotesque',
    family: 'Bricolage Grotesque',
    npmVersion: '6.0.1',
    npmIntegrity:
      'sha512-1TgYdnajtn9+3VNqgBfjPYEidg1ZZ0UK+uw1dO3ZqXp8OjJgv6v9s/qRafZItevbvZb+pt6025lAjUdBAho4Lg==',
    faces: [
      { weight: 400, style: 'normal', id: 'bricolage-grotesque-400' },
      { weight: 700, style: 'normal', id: 'bricolage-grotesque-700' },
    ],
  },
  {
    kind: 'github-ttf',
    id: 'playfair-display',
    family: 'Playfair Display',
    license: 'OFL-1.1',
    reservedFontName: true,
    githubCommit: PLAYFAIR_COMMIT,
    dirPath: 'ofl/playfairdisplay',
    ttfSubdir: 'static',
    rfName: 'Playfair Display',
    listViaApi: true,
    faces: [
      {
        id: 'playfair-display-400',
        weight: 400,
        style: 'normal',
        ttfName: 'PlayfairDisplay-Regular.ttf',
        destName: '400-normal.ttf',
        expectedBytes: 210208,
      },
      {
        id: 'playfair-display-700',
        weight: 700,
        style: 'normal',
        ttfName: 'PlayfairDisplay-Bold.ttf',
        destName: '700-normal.ttf',
        expectedBytes: 213592,
      },
      {
        id: 'playfair-display-400-italic',
        weight: 400,
        style: 'italic',
        ttfName: 'PlayfairDisplay-Italic.ttf',
        destName: '400-italic.ttf',
        expectedBytes: 213028,
      },
    ],
  },
  {
    kind: 'github-ttf',
    id: 'ibm-plex-mono',
    family: 'IBM Plex Mono',
    license: 'OFL-1.1',
    reservedFontName: true,
    githubCommit: GOOGLE_FONTS_D50_COMMIT,
    dirPath: 'ofl/ibmplexmono',
    ttfSubdir: '',
    rfName: 'Plex',
    listViaApi: false,
    faces: [
      {
        id: 'ibm-plex-mono-400',
        weight: 400,
        style: 'normal',
        ttfName: 'IBMPlexMono-Regular.ttf',
        destName: '400-normal.ttf',
        expectedBytes: 135580,
      },
      {
        id: 'ibm-plex-mono-500',
        weight: 500,
        style: 'normal',
        ttfName: 'IBMPlexMono-Medium.ttf',
        destName: '500-normal.ttf',
        expectedBytes: 136704,
      },
    ],
  },
  {
    kind: 'npm-ofl',
    id: 'cutive-mono',
    family: 'Cutive Mono',
    npmVersion: '6.0.0',
    npmIntegrity:
      'sha512-qsSGKOiacX6JvH+UFZvrOrC4FxhoDPyLD38WEfU9PUtEwPFKHzFUJtzFKnNBpZXkjnsKkWgL8lXgvUH4vR8YuA==',
    faces: [{ weight: 400, style: 'normal', id: 'cutive-mono-400' }],
  },
  {
    kind: 'npm-apache',
    id: 'special-elite',
    family: 'Special Elite',
    npmVersion: '6.0.0',
    npmIntegrity:
      'sha512-zM5+OO+f9zuxMZytiAk1fw0y+te/p+6Og3bQiYke7uu0MPTk6tLYgWmz/O/m+3Mta4QBPNC/l31uWikzIzueMg==',
    apacheDir: 'specialelite',
    upstreamTtf: 'SpecialElite-Regular.ttf',
    faces: [{ weight: 400, style: 'normal', id: 'special-elite-400' }],
  },
  {
    kind: 'npm-apache',
    id: 'permanent-marker',
    family: 'Permanent Marker',
    npmVersion: '6.0.0',
    npmIntegrity:
      'sha512-2meK1nC2V1ibe1adZoaxQMtqJkQbJ/QdUjUEyq+l2vRwbm7jKfNUWmhqfjuiWgS0JPsiqZ7lZvdHG0aQPwQdFQ==',
    apacheDir: 'permanentmarker',
    upstreamTtf: 'PermanentMarker-Regular.ttf',
    faces: [{ weight: 400, style: 'normal', id: 'permanent-marker-400' }],
  },
  {
    kind: 'npm-ofl',
    id: 'rubik-spray-paint',
    family: 'Rubik Spray Paint',
    npmVersion: '6.0.0',
    npmIntegrity:
      'sha512-ZjFYCzPAYZAsKbJuIx4AyQ9X6yR+bXfadgYZ01sI5LRz1fBRogtos9KNezluMekhbTh9Y0/UpHbBuiNMVge6jQ==',
    faces: [{ weight: 400, style: 'normal', id: 'rubik-spray-paint-400' }],
  },
];

function fail(message) {
  throw new Error(`[fetch-bundled-fonts] ${message}`);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function sha256Hex(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function posixJoin(...parts) {
  return parts.join('/');
}

async function fetchBytes(url) {
  const parsed = new URL(url);
  assert(parsed.protocol === 'https:', `Refusing non-HTTPS URL: ${url}`);
  assert(
    ALLOWED_HOSTS.has(parsed.hostname),
    `Refusing host outside supply-chain allowlist: ${parsed.hostname}`,
  );
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
    redirect: 'follow',
  });
  assert(response.ok, `HTTP ${response.status} fetching ${url}`);
  const finalUrl = new URL(response.url || url);
  assert(
    finalUrl.protocol === 'https:' && ALLOWED_HOSTS.has(finalUrl.hostname),
    `Redirected to disallowed target for ${url}: ${response.url}`,
  );
  return Buffer.from(await response.arrayBuffer());
}

async function fetchCachedText(url, cacheKey) {
  const dir = path.join(CACHE_DIR, 'upstream');
  fs.mkdirSync(dir, { recursive: true });
  const cachePath = path.join(dir, cacheKey);
  if (fs.existsSync(cachePath)) {
    return fs.readFileSync(cachePath);
  }
  const bytes = await fetchBytes(url);
  fs.writeFileSync(cachePath, bytes);
  return bytes;
}

function verifySha512Sri(bytes, integrity, label) {
  assert(
    typeof integrity === 'string' && integrity.startsWith('sha512-'),
    `${label}: expected sha512 SRI integrity, got ${integrity}`,
  );
  const expected = Buffer.from(integrity.slice('sha512-'.length), 'base64');
  const actual = crypto.createHash('sha512').update(bytes).digest();
  assert(
    expected.length === actual.length &&
      crypto.timingSafeEqual(expected, actual),
    `${label}: sha512 integrity mismatch`,
  );
}

async function loadNpmTarball({ pkg, version, integrity }) {
  const npmPackage = `@fontsource/${pkg}`;
  const metaUrl = `https://registry.npmjs.org/@fontsource%2f${pkg}/${version}`;
  const tarballUrl = `https://registry.npmjs.org/@fontsource/${pkg}/-/${pkg}-${version}.tgz`;
  const metaRaw = await fetchBytes(metaUrl);
  const meta = JSON.parse(metaRaw.toString('utf8'));
  assert(meta.name === npmPackage, `${npmPackage}: registry name mismatch`);
  assert(
    meta.version === version,
    `${npmPackage}: registry version ${meta.version} != ${version}`,
  );
  assert(
    meta.dist && meta.dist.integrity === integrity,
    `${npmPackage}@${version}: live registry integrity ${meta.dist?.integrity} != pinned ${integrity}`,
  );
  assert(
    meta.dist.tarball === tarballUrl,
    `${npmPackage}@${version}: unexpected tarball URL ${meta.dist.tarball}`,
  );

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const tgzPath = path.join(CACHE_DIR, `${pkg}-${version}.tgz`);
  let tgzBytes = null;
  if (fs.existsSync(tgzPath)) {
    const cached = fs.readFileSync(tgzPath);
    try {
      verifySha512Sri(cached, integrity, `${npmPackage}@${version} (cached)`);
      tgzBytes = cached;
    } catch {
      tgzBytes = null;
    }
  }
  if (!tgzBytes) {
    tgzBytes = await fetchBytes(tarballUrl);
    verifySha512Sri(tgzBytes, integrity, `${npmPackage}@${version}`);
    fs.writeFileSync(tgzPath, tgzBytes);
  }

  const extractDir = path.join(CACHE_DIR, 'extracted', `${pkg}-${version}`);
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });

  let listing;
  try {
    listing = execFileSync('tar', ['-tzf', tgzPath], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    fail(`tar -tzf failed for ${tgzPath}: ${error.message}`);
  }
  for (const entry of listing.split('\n')) {
    if (!entry) continue;
    const clean = entry.replace(/\/$/, '');
    assert(
      clean === 'package' || clean.startsWith('package/'),
      `${npmPackage}: unsafe tar member outside package/: ${entry}`,
    );
    assert(
      !entry.startsWith('/') &&
        !entry.includes('\\') &&
        entry.split('/').every((seg) => seg !== '..'),
      `${npmPackage}: unsafe tar member path: ${entry}`,
    );
  }

  try {
    execFileSync('tar', ['-xzf', tgzPath, '-C', extractDir], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const stderr = error.stderr ? error.stderr.toString() : '';
    fail(`tar -xzf failed for ${tgzPath}: ${error.message}\n${stderr}`);
  }

  const packageDir = path.join(extractDir, 'package');
  const pkgJson = JSON.parse(
    fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
  );
  assert(
    pkgJson.name === npmPackage && pkgJson.version === version,
    `${npmPackage}: extracted package.json mismatch (${pkgJson.name}@${pkgJson.version})`,
  );
  assert(
    typeof pkgJson.license === 'string',
    `${npmPackage}: package.json missing license field`,
  );

  return { packageDir, pkgJson, npmPackage, version, integrity, tarballUrl };
}

function verifyWoff2(bytes, label) {
  assert(bytes.length > 12, `${label}: file too small for WOFF2`);
  assert(
    bytes.toString('latin1', 0, 4) === 'wOF2',
    `${label}: missing wOF2 magic (got ${bytes.toString('hex', 0, 4)})`,
  );
}

function parseSfntTables(bytes, label) {
  assert(bytes.length >= 12, `${label}: TTF smaller than sfnt header`);
  const magicHex = bytes.toString('hex', 0, 4);
  assert(
    magicHex === '00010000' || bytes.toString('latin1', 0, 4) === 'true',
    `${label}: not a TrueType sfnt (magic ${magicHex})`,
  );
  const numTables = bytes.readUInt16BE(4);
  assert(
    numTables > 0 && 12 + numTables * 16 <= bytes.length,
    `${label}: invalid sfnt table directory (numTables=${numTables})`,
  );
  const tables = new Map();
  for (let i = 0; i < numTables; i++) {
    const record = 12 + i * 16;
    const tag = bytes.toString('latin1', record, record + 4);
    const offset = bytes.readUInt32BE(record + 8);
    const length = bytes.readUInt32BE(record + 12);
    assert(
      offset + length <= bytes.length,
      `${label}: table ${tag} out of file bounds`,
    );
    tables.set(tag, { offset, length });
  }
  return tables;
}

function verifyStaticTtf(bytes, { label, weight, style }) {
  const tables = parseSfntTables(bytes, label);
  for (const required of ['cmap', 'head', 'hhea', 'hmtx', 'maxp']) {
    assert(
      tables.has(required),
      `${label}: missing required table ${required}`,
    );
  }
  assert(!tables.has('fvar'), `${label}: variable font has fvar table`);
  assert(tables.has('OS/2'), `${label}: missing OS/2 table`);
  const os2 = tables.get('OS/2');
  const head = tables.get('head');
  assert(os2.length >= 6 && head.length >= 46, `${label}: short OS/2 or head`);
  const usWeightClass = bytes.readUInt16BE(os2.offset + 4);
  const macStyle = bytes.readUInt16BE(head.offset + 44);
  const isItalic = (macStyle & 0x02) !== 0;
  assert(
    usWeightClass === weight,
    `${label}: OS/2 usWeightClass ${usWeightClass} != expected ${weight}`,
  );
  assert(
    isItalic === (style === 'italic'),
    `${label}: head.macStyle italic=${isItalic} != expected style ${style}`,
  );
}

function extractCopyrightLine(licenseText, label) {
  const lines = licenseText.split(/\r?\n/);
  const line = lines.find((l) => l.startsWith('Copyright '));
  assert(line, `${label}: no copyright line in license text`);
  return line;
}

function parseMetadataPbCopyright(metadataText, ttfFilename, label) {
  assert(
    /license:\s*"APACHE2"/.test(metadataText),
    `${label}: METADATA.pb license is not APACHE2`,
  );
  const blocks = metadataText.split(/\n\s*fonts\s*\{/);
  for (const block of blocks.slice(1)) {
    if (!block.includes(`filename: "${ttfFilename}"`)) continue;
    const match = block.match(/copyright:\s*"((?:[^"\\]|\\.)*)"/);
    if (match) {
      const copyright = match[1].replace(/\\"/g, '"');
      assert(
        copyright.startsWith('Copyright ') &&
          !copyright.includes('\n') &&
          !copyright.includes('\r'),
        `${label}: unexpected copyright string from METADATA.pb`,
      );
      return copyright;
    }
  }
  return fail(`${label}: no copyright entry for ${ttfFilename} in METADATA.pb`);
}

function createCollector() {
  const outputs = new Map();
  const files = [];

  function addOutput(relPath, bytes) {
    assert(!outputs.has(relPath), `Duplicate output path: ${relPath}`);
    outputs.set(relPath, bytes);
  }

  function addFileRecord({
    relPath,
    bytes,
    fontId,
    subset,
    weight,
    style,
    fileExt,
    sourceUrl,
    sourceIntegrity,
  }) {
    assert(!files.some((f) => f.path === relPath), `Duplicate file ${relPath}`);
    const sha256 = sha256Hex(bytes);
    if (sourceIntegrity.startsWith('sha256-')) {
      assert(
        sourceIntegrity === `sha256-${sha256}`,
        `${relPath}: source sha256 mismatch`,
      );
    } else {
      assert(
        sourceIntegrity.startsWith('sha512-'),
        `${relPath}: invalid sourceIntegrity`,
      );
    }
    addOutput(relPath, bytes);
    files.push({
      path: relPath,
      sha256,
      bytes: bytes.byteLength,
      fontId,
      subset,
      weight,
      style,
      fileExt,
      sourceUrl,
      sourceIntegrity,
    });
  }

  return { outputs, files, addOutput, addFileRecord };
}

function buildWoff2Faces(spec, tarball, collector) {
  const { packageDir } = tarball;
  const packageFiles = fs.readdirSync(path.join(packageDir, 'files'));
  const faces = [];
  for (const faceSpec of spec.faces) {
    const latinName = `${spec.id}-latin-${faceSpec.weight}-${faceSpec.style}.woff2`;
    const latinExtName = `${spec.id}-latin-ext-${faceSpec.weight}-${faceSpec.style}.woff2`;
    assert(
      packageFiles.includes(latinName),
      `${spec.id}: missing ${latinName} in package files/`,
    );
    if (spec.kind === 'npm-apache') {
      assert(
        !packageFiles.includes(latinExtName),
        `${spec.id}: unexpected latin-ext file appeared; review subset policy`,
      );
    }
    const hasLatinExt = packageFiles.includes(latinExtName);
    const latinBytes = fs.readFileSync(
      path.join(packageDir, 'files', latinName),
    );
    verifyWoff2(latinBytes, latinName);
    const latinRel = posixJoin(
      spec.id,
      `latin-${faceSpec.weight}-${faceSpec.style}.woff2`,
    );
    collector.addFileRecord({
      relPath: latinRel,
      bytes: latinBytes,
      fontId: faceSpec.id,
      subset: 'latin',
      weight: faceSpec.weight,
      style: faceSpec.style,
      fileExt: 'woff2',
      sourceUrl: tarball.tarballUrl,
      sourceIntegrity: tarball.integrity,
    });
    const faceFiles = { latin: latinRel };
    if (hasLatinExt) {
      const extBytes = fs.readFileSync(
        path.join(packageDir, 'files', latinExtName),
      );
      verifyWoff2(extBytes, latinExtName);
      const extRel = posixJoin(
        spec.id,
        `latin-ext-${faceSpec.weight}-${faceSpec.style}.woff2`,
      );
      collector.addFileRecord({
        relPath: extRel,
        bytes: extBytes,
        fontId: faceSpec.id,
        subset: 'latin-ext',
        weight: faceSpec.weight,
        style: faceSpec.style,
        fileExt: 'woff2',
        sourceUrl: tarball.tarballUrl,
        sourceIntegrity: tarball.integrity,
      });
      faceFiles.latinExt = extRel;
    }
    faces.push({
      id: faceSpec.id,
      weight: faceSpec.weight,
      style: faceSpec.style,
      fileExt: 'woff2',
      files: faceFiles,
    });
  }
  return faces;
}

async function buildNpmOflFamily(spec, collector) {
  const tarball = await loadNpmTarball({
    pkg: spec.id,
    version: spec.npmVersion,
    integrity: spec.npmIntegrity,
  });
  assert(
    tarball.pkgJson.license === 'OFL-1.1',
    `${spec.id}: package.json license ${tarball.pkgJson.license} != OFL-1.1`,
  );
  const licenseBuf = fs.readFileSync(path.join(tarball.packageDir, 'LICENSE'));
  const licenseText = licenseBuf.toString('utf8');
  assert(
    licenseText.includes('SIL Open Font License'),
    `${spec.id}: LICENSE missing SIL Open Font License`,
  );
  const copyright = extractCopyrightLine(licenseText, spec.id);
  assert(
    !/reserved font name/i.test(copyright),
    `${spec.id}: copyright line unexpectedly declares RFN: ${copyright}`,
  );

  const licenseRel = posixJoin(spec.id, 'OFL.txt');
  collector.addOutput(licenseRel, licenseBuf);
  const faces = buildWoff2Faces(spec, tarball, collector);

  return {
    id: spec.id,
    family: spec.family,
    license: 'OFL-1.1',
    licenseFile: licenseRel,
    copyright,
    sourceUrl: tarball.tarballUrl,
    reservedFontName: false,
    source: {
      npmPackage: tarball.npmPackage,
      npmVersion: tarball.version,
      npmIntegrity: tarball.integrity,
    },
    faces,
  };
}

async function buildNpmApacheFamily(spec, collector) {
  const tarball = await loadNpmTarball({
    pkg: spec.id,
    version: spec.npmVersion,
    integrity: spec.npmIntegrity,
  });
  assert(
    tarball.pkgJson.license === 'Apache-2.0',
    `${spec.id}: package.json license ${tarball.pkgJson.license} != Apache-2.0`,
  );
  const pkgLicenseText = fs.readFileSync(
    path.join(tarball.packageDir, 'LICENSE'),
    'utf8',
  );
  assert(
    pkgLicenseText.includes('Apache License') &&
      pkgLicenseText.includes('Version 2.0'),
    `${spec.id}: package LICENSE is not Apache License 2.0`,
  );

  const baseUrl = `https://raw.githubusercontent.com/google/fonts/${GOOGLE_FONTS_D50_COMMIT}/apache/${spec.apacheDir}`;
  const licenseUrl = `${baseUrl}/LICENSE.txt`;
  const metadataUrl = `${baseUrl}/METADATA.pb`;
  const licenseBuf = await fetchCachedText(
    licenseUrl,
    `${spec.apacheDir}-LICENSE.txt`,
  );
  const licenseText = licenseBuf.toString('utf8');
  assert(
    licenseText.includes('Apache License') &&
      licenseText.includes('Version 2.0'),
    `${spec.id}: upstream LICENSE.txt is not Apache License 2.0`,
  );
  const metadataText = (
    await fetchCachedText(metadataUrl, `${spec.apacheDir}-METADATA.pb`)
  ).toString('utf8');
  const copyright = parseMetadataPbCopyright(
    metadataText,
    spec.upstreamTtf,
    spec.id,
  );

  const licenseRel = posixJoin(spec.id, 'LICENSE.txt');
  collector.addOutput(licenseRel, licenseBuf);
  const faces = buildWoff2Faces(spec, tarball, collector);

  return {
    id: spec.id,
    family: spec.family,
    license: 'Apache-2.0',
    licenseFile: licenseRel,
    copyright,
    sourceUrl: tarball.tarballUrl,
    reservedFontName: false,
    source: {
      npmPackage: tarball.npmPackage,
      npmVersion: tarball.version,
      npmIntegrity: tarball.integrity,
      githubCommit: GOOGLE_FONTS_D50_COMMIT,
      githubUrls: [licenseUrl, metadataUrl].sort(compareStrings),
    },
    faces,
  };
}

async function buildGithubTtfFamily(spec, collector) {
  const rawBase = `https://raw.githubusercontent.com/google/fonts/${spec.githubCommit}/${spec.dirPath}`;
  const licenseUrl = `${rawBase}/OFL.txt`;
  const licenseBuf = await fetchCachedText(licenseUrl, `${spec.id}-OFL.txt`);
  const licenseText = licenseBuf.toString('utf8');
  assert(
    licenseText.includes('SIL Open Font License'),
    `${spec.id}: upstream OFL.txt missing SIL Open Font License`,
  );
  const copyright = extractCopyrightLine(licenseText, spec.id);
  assert(
    copyright.includes('Reserved Font Name') &&
      copyright.includes(`"${spec.rfName}"`),
    `${spec.id}: RFN copyright line mismatch: ${copyright}`,
  );

  const githubUrls = [licenseUrl];
  let sourceUrl = licenseUrl;
  let listedNames = null;
  if (spec.listViaApi) {
    const apiUrl = `https://api.github.com/repos/google/fonts/contents/${spec.dirPath}/${spec.ttfSubdir}?ref=${spec.githubCommit}`;
    const raw = await fetchCachedText(apiUrl, `${spec.id}-contents.json`);
    const entries = JSON.parse(raw.toString('utf8'));
    assert(
      Array.isArray(entries),
      `${spec.id}: contents API did not return an array`,
    );
    listedNames = entries.map((e) => e.name);
    sourceUrl = apiUrl;
    githubUrls.push(apiUrl);
  }

  const licenseRel = posixJoin(spec.id, 'OFL.txt');
  collector.addOutput(licenseRel, licenseBuf);

  const ttfDirUrl = spec.ttfSubdir ? `${rawBase}/${spec.ttfSubdir}` : rawBase;
  const faces = [];
  for (const faceSpec of spec.faces) {
    if (listedNames) {
      assert(
        listedNames.includes(faceSpec.ttfName),
        `${spec.id}: ${spec.ttfSubdir}/ missing ${faceSpec.ttfName}`,
      );
    }
    const ttfUrl = `${ttfDirUrl}/${faceSpec.ttfName}`;
    githubUrls.push(ttfUrl);
    const bytes = await fetchCachedText(
      ttfUrl,
      `${spec.id}-${faceSpec.ttfName}`,
    );
    assert(
      bytes.byteLength === faceSpec.expectedBytes,
      `${ttfUrl}: byte length ${bytes.byteLength} != pinned ${faceSpec.expectedBytes}`,
    );
    verifyStaticTtf(bytes, {
      label: faceSpec.ttfName,
      weight: faceSpec.weight,
      style: faceSpec.style,
    });
    const relPath = posixJoin(spec.id, faceSpec.destName);
    collector.addFileRecord({
      relPath,
      bytes,
      fontId: faceSpec.id,
      subset: 'full',
      weight: faceSpec.weight,
      style: faceSpec.style,
      fileExt: 'ttf',
      sourceUrl: ttfUrl,
      sourceIntegrity: `sha256-${sha256Hex(bytes)}`,
    });
    faces.push({
      id: faceSpec.id,
      weight: faceSpec.weight,
      style: faceSpec.style,
      fileExt: 'ttf',
      files: { latin: relPath },
    });
  }

  githubUrls.sort(compareStrings);
  return {
    id: spec.id,
    family: spec.family,
    license: spec.license,
    licenseFile: licenseRel,
    copyright,
    sourceUrl,
    reservedFontName: spec.reservedFontName,
    source: {
      githubCommit: spec.githubCommit,
      githubUrls,
    },
    faces,
  };
}

async function main() {
  const collector = createCollector();
  const families = [];
  for (const spec of FAMILY_SPECS) {
    if (spec.kind === 'npm-ofl') {
      families.push(await buildNpmOflFamily(spec, collector));
    } else if (spec.kind === 'npm-apache') {
      families.push(await buildNpmApacheFamily(spec, collector));
    } else if (spec.kind === 'github-ttf') {
      families.push(await buildGithubTtfFamily(spec, collector));
    } else {
      fail(`Unknown family kind: ${spec.kind}`);
    }
  }

  const { outputs, files } = collector;
  files.sort((a, b) => compareStrings(a.path, b.path));
  const manifest = { families, files };
  const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sortedOutputs = [...outputs.entries()].sort((a, b) =>
    compareStrings(a[0], b[0]),
  );
  for (const [relPath, bytes] of sortedOutputs) {
    const dest = path.join(OUT_DIR, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, bytes);
  }
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), manifestBuf);

  const fontBytes = files.reduce((sum, entry) => sum + entry.bytes, 0);
  const nonFontBytes = sortedOutputs.reduce((sum, [relPath, bytes]) => {
    const isFont = files.some((f) => f.path === relPath);
    return isFont ? sum : sum + bytes.byteLength;
  }, 0);
  const totalBytes = fontBytes + nonFontBytes + manifestBuf.byteLength;
  const faceCount = families.reduce((sum, f) => sum + f.faces.length, 0);

  console.log(
    `Wrote ${outputs.size + 1} files under public/fonts (${files.length} font binaries, ${faceCount} faces, ${families.length} families).`,
  );
  console.log(
    `Font binary bytes: ${fontBytes} (${(fontBytes / 1024 / 1024).toFixed(3)} MiB); total public/fonts bytes: ${totalBytes} (${(totalBytes / 1024 / 1024).toFixed(3)} MiB).`,
  );
  for (const family of families) {
    const famFiles = files.filter((f) =>
      family.faces.some((face) => face.id === f.fontId),
    );
    const famBytes = famFiles.reduce((n, f) => n + f.bytes, 0);
    console.log(
      `  ${family.id}: ${family.license}, reservedFontName=${family.reservedFontName}, faces=${family.faces.length}, fontFiles=${famFiles.length}, fontBytes=${famBytes}, copyright=${family.copyright}`,
    );
  }
  const missingLatinExt = families
    .flatMap((f) => f.faces)
    .filter((f) => f.fileExt === 'woff2' && !f.files.latinExt)
    .map((f) => f.id);
  console.log(
    `WOFF2 faces without latin-ext subset: ${missingLatinExt.length ? missingLatinExt.join(', ') : 'none'}`,
  );
  console.log(`manifest.json sha256: ${sha256Hex(manifestBuf)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
