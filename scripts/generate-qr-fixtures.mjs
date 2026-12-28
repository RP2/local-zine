/**
 * Dev-only maintainer script that generates tests/fixtures/qr-golden.json.
 *
 * Never imported by app code, build, or Vitest. Never installs anything into the
 * repo. Loads two zero-dependency oracle packages from an external temp directory
 * populated ONLY with `npm pack` (zero transitive deps, zero lifecycle scripts):
 *
 *   mkdir -p /tmp/opencode/qr-tools/encoder /tmp/opencode/qr-tools/decoder
 *   npm pack qrcode-generator@1.4.4 --pack-destination /tmp/opencode/qr-tools/encoder
 *   npm pack jsqr@1.4.0 --pack-destination /tmp/opencode/qr-tools/decoder
 *   tar -xzf /tmp/opencode/qr-tools/encoder/qrcode-generator-1.4.4.tgz -C /tmp/opencode/qr-tools/encoder
 *   tar -xzf /tmp/opencode/qr-tools/decoder/jsqr-1.4.0.tgz -C /tmp/opencode/qr-tools/decoder
 *   QR_TOOLS_DIR=/tmp/opencode/qr-tools node scripts/generate-qr-fixtures.mjs
 *
 * This script verifies sha512 integrity of both tarballs (when present) against
 * pinned registry dist.integrity values and checks extracted package.json versions
 * BEFORE loading either library via createRequire:
 *
 *   qrcode-generator@1.4.4 sha512-HM7yY8O2ilqhmULxGMpcHSF1EhJJ9yBj8gvDEuZ6M+KGJ0YY2hKpnXvRD+hZPLrDVck3ExIGhmPtSdcjC+guuw==
 *   jsqr@1.4.0            sha512-dxLob7q65Xg2DvstYkRpkYtmKm2sPJ9oFhrhmudT1dZvNFFTlroai3AWSpLey/w5vMcLBXRgOJsbXpdN9HzU/A==
 *
 * Verified oracle facts (from extracted source):
 * - qrcode-generator@1.4.4 (Kazuhiko Arase, MIT, zero dependencies, UMD package/qrcode.js)
 *   is an independent codebase from Project Nayuki / uqr. Its make() looks up RS blocks
 *   directly from QRRSBlock.getRSBlocks(typeNumber, QRErrorCorrectionLevel[ecc]) with no
 *   ECC boosting and honors pinned typeNumber (throws 'code length overflow...' if data
 *   does not fit). errorCorrectionLevel is passed as 'L' | 'M' | 'Q' | 'H'.
 * - Byte mode is forced with qr.addData(str, 'Byte') -> qr8BitByte, which calls
 *   qrcode.stringToBytes(str). Default stringToBytes pushes charCodeAt & 0xff, so we
 *   pass a Latin-1 binary string built from exact UTF-8 bytes: every byte 0..255 maps
 *   1:1 into byte-mode codewords with zero global monkey-patching.
 * - qrcode-generator@1.4.4 make() chooses a mask via internal getBestMaskPattern(),
 *   which scores masks 0..7 with QRUtil.getLostPoint(_this) reading only the instance's
 *   public getModuleCount() and isDark(row, col). During make() we wrap those two public
 *   methods on our qr instance only so non-target passes report an all-dark (highest
 *   penalty) grid; the library then picks the target mask and runs its own unmodified
 *   makeImpl(false, targetMask) + setupTypeInfo + mapData. Methods are restored in
 *   finally and we read the final matrix from the restored isDark. Every fixture also
 *   passes a BCH format-info decode check (0 bit errors on ecc + mask) AND jsQR decode
 *   verification (single byte segment, binaryData === original UTF-8 bytes).
 * - jsqr@1.4.0 (Apache-2.0, zero dependencies, package/dist/jsQR.js) returns
 *   { binaryData: number[], data, chunks, version, location }; binaryData holds raw
 *   decoded byte-segment bytes.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const QRCODE_GENERATOR_VERSION = '1.4.4';
const QRCODE_GENERATOR_INTEGRITY =
  'sha512-HM7yY8O2ilqhmULxGMpcHSF1EhJJ9yBj8gvDEuZ6M+KGJ0YY2hKpnXvRD+hZPLrDVck3ExIGhmPtSdcjC+guuw==';
const JSQR_VERSION = '1.4.0';
const JSQR_INTEGRITY =
  'sha512-dxLob7q65Xg2DvstYkRpkYtmKm2sPJ9oFhrhmudT1dZvNFFTlroai3AWSpLey/w5vMcLBXRgOJsbXpdN9HzU/A==';

const ECC_LEVELS = ['L', 'M', 'Q', 'H'];
const ECC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);
const G15 =
  (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1;

const toolsDir = process.env.QR_TOOLS_DIR || '/tmp/opencode/qr-tools';
const encoderDir = join(toolsDir, 'encoder');
const decoderDir = join(toolsDir, 'decoder');
const encoderTgz = join(
  encoderDir,
  `qrcode-generator-${QRCODE_GENERATOR_VERSION}.tgz`,
);
const decoderTgz = join(decoderDir, `jsqr-${JSQR_VERSION}.tgz`);
const encoderPkgJson = join(encoderDir, 'package', 'package.json');
const decoderPkgJson = join(decoderDir, 'package', 'package.json');
const encoderJs = join(encoderDir, 'package', 'qrcode.js');
const decoderJs = join(decoderDir, 'package', 'dist', 'jsQR.js');

function verifySha512(filePath, expectedIntegrity) {
  assert.ok(
    existsSync(filePath),
    `Missing tarball ${filePath} (run npm pack commands in header first)`,
  );
  const digest = createHash('sha512')
    .update(readFileSync(filePath))
    .digest('base64');
  const expected = expectedIntegrity.slice('sha512-'.length);
  assert.equal(digest, expected, `sha512 mismatch for ${filePath}`);
}

verifySha512(encoderTgz, QRCODE_GENERATOR_INTEGRITY);
verifySha512(decoderTgz, JSQR_INTEGRITY);
assert.equal(
  JSON.parse(readFileSync(encoderPkgJson, 'utf8')).version,
  QRCODE_GENERATOR_VERSION,
);
assert.equal(
  JSON.parse(readFileSync(decoderPkgJson, 'utf8')).version,
  JSQR_VERSION,
);

const require = createRequire(import.meta.url);
const qrcode = require(encoderJs);
const jsQR = require(decoderJs);
assert.equal(typeof qrcode, 'function');
assert.equal(typeof jsQR, 'function');

function toBinaryString(bytes) {
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
}

function tryEncodeAtVersion(bytes, ecc, version) {
  const qr = qrcode(version, ecc);
  qr.addData(toBinaryString(bytes), 'Byte');
  try {
    qr.make();
    return true;
  } catch {
    return false;
  }
}

function findMinimalVersion(bytes, ecc) {
  for (let v = 1; v <= 40; v += 1) {
    if (tryEncodeAtVersion(bytes, ecc, v)) {
      if (v > 1) {
        assert.equal(
          tryEncodeAtVersion(bytes, ecc, v - 1),
          false,
          `Expected v-1=${v - 1} to fail for ${bytes.length} bytes at ECC ${ecc}`,
        );
      }
      assert.ok(
        tryEncodeAtVersion(bytes, ecc, v),
        `Expected v=${v} to succeed for ${bytes.length} bytes at ECC ${ecc}`,
      );
      return v;
    }
  }
  throw new Error(
    `Payload of ${bytes.length} bytes does not fit ECC ${ecc} in v1..40`,
  );
}

function autoVersionOf(bytes, ecc) {
  const qr = qrcode(0, ecc);
  qr.addData(toBinaryString(bytes), 'Byte');
  qr.make();
  const size = qr.getModuleCount();
  assert.equal((size - 17) % 4, 0);
  return (size - 17) / 4;
}

function encodeMatrix(bytes, ecc, version, maskOrNull) {
  const qr = qrcode(version, ecc);
  qr.addData(toBinaryString(bytes), 'Byte');
  const origGetModuleCount = qr.getModuleCount;
  const origIsDark = qr.isDark;
  try {
    if (maskOrNull !== null) {
      let pass = -1;
      qr.getModuleCount = function () {
        pass += 1;
        return origGetModuleCount();
      };
      qr.isDark = function (r, c) {
        return pass !== maskOrNull ? true : origIsDark(r, c);
      };
    }
    qr.make();
  } finally {
    qr.getModuleCount = origGetModuleCount;
    qr.isDark = origIsDark;
  }
  const size = qr.getModuleCount();
  assert.equal(size, 17 + 4 * version);
  const rows = [];
  for (let r = 0; r < size; r += 1) {
    let line = '';
    for (let c = 0; c < size; c += 1) {
      const dark = qr.isDark(r, c);
      assert.equal(typeof dark, 'boolean');
      line += dark ? '1' : '0';
    }
    rows.push(line);
  }
  return rows;
}

function bchDigit(value) {
  let n = 0;
  let v = value;
  while (v !== 0) {
    n += 1;
    v >>>= 1;
  }
  return n;
}

function bchTypeInfo(data) {
  let d = data << 10;
  while (bchDigit(d) - bchDigit(G15) >= 0) {
    d ^= G15 << (bchDigit(d) - bchDigit(G15));
  }
  return ((data << 10) | d) ^ G15_MASK;
}

function popcount(x) {
  let n = 0;
  let v = x;
  while (v !== 0) {
    n += v & 1;
    v >>>= 1;
  }
  return n;
}

function assertFormatInfo(matrix, ecc, mask) {
  const coords = [
    [0, 8],
    [1, 8],
    [2, 8],
    [3, 8],
    [4, 8],
    [5, 8],
    [7, 8],
    [8, 8],
    [8, 7],
    [8, 5],
    [8, 4],
    [8, 3],
    [8, 2],
    [8, 1],
    [8, 0],
  ];
  let bits = 0;
  for (let i = 0; i < 15; i += 1) {
    const [r, c] = coords[i];
    if (matrix[r][c] === '1') bits |= 1 << i;
  }
  const expected = bchTypeInfo((ECC_FORMAT_BITS[ecc] << 3) | mask);
  assert.equal(
    popcount(bits ^ expected),
    0,
    'Format info mismatch on ecc/mask',
  );
}

function assertFinderAtOrigin(matrix) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const expected =
        r === 0 ||
        r === 6 ||
        c === 0 ||
        c === 6 ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      assert.equal(
        matrix[r][c] === '1',
        expected,
        `Finder mismatch at ${r},${c}`,
      );
    }
  }
}

function renderRgba(matrix, scale = 4, quiet = 4) {
  const n = matrix.length;
  const side = (n + quiet * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    const mr = Math.floor(y / scale) - quiet;
    for (let x = 0; x < side; x += 1) {
      const mc = Math.floor(x / scale) - quiet;
      const dark =
        mr >= 0 && mr < n && mc >= 0 && mc < n && matrix[mr][mc] === '1';
      const idx = (y * side + x) * 4;
      const value = dark ? 0 : 255;
      data[idx] = value;
      data[idx + 1] = value;
      data[idx + 2] = value;
      data[idx + 3] = 255;
    }
  }
  return { data, side };
}

function assertJsQrDecodes(matrix, bytes, expectedVersion, label) {
  const { data, side } = renderRgba(matrix);
  const result = jsQR(data, side, side);
  assert.ok(result !== null, `jsQR failed to decode fixture "${label}"`);
  assert.deepEqual(
    Array.from(result.binaryData),
    Array.from(bytes),
    `jsQR binaryData mismatch on "${label}"`,
  );
  assert.equal(
    result.version,
    expectedVersion,
    `jsQR version mismatch on "${label}"`,
  );
  assert.equal(
    result.chunks.length,
    1,
    `Expected single byte chunk on "${label}"`,
  );
  assert.equal(
    result.chunks[0].type,
    'byte',
    `Expected byte mode on "${label}"`,
  );
  assert.deepEqual(
    Array.from(result.chunks[0].bytes),
    Array.from(bytes),
    `jsQR byte chunk mismatch on "${label}"`,
  );
}

function deterministicAscii(length, seed) {
  const alphabet =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789';
  let state = seed >>> 0;
  let out = '';
  for (let i = 0; i < length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out += alphabet[state % alphabet.length];
  }
  return out;
}

const specs = [
  { name: 'url-short-a', text: 'https://a.b' },
  { name: 'url-example', text: 'https://example.com' },
  { name: 'url-portfolio-zine', text: 'https://rileyperalta.com/zine' },
  { name: 'url-localhost', text: 'http://localhost:4321/' },
  {
    name: 'url-query-medium',
    text: 'https://example.com/search?page=2&lang=en&view=grid',
  },
  {
    name: 'url-query-portfolio',
    text: 'https://rileyperalta.com/archive/2026/zines/index.html?page=2&lang=en&view=grid&edition=autumn',
  },
  { name: 'ascii-greeting', text: 'Hello, zine!' },
  { name: 'ascii-short-phrase', text: 'Fold once, cut twice.' },
  {
    name: 'ascii-manifesto',
    text: 'One sheet, eight pages. Fold once, share locally, keep your photos yours.',
  },
  {
    name: 'ascii-punctuation',
    text: 'AZ09 !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~',
  },
  {
    name: 'ascii-newlines-spaces',
    text: 'Line one\nLine two\n\nLine four  (double space)',
  },
  { name: 'alnum-hello', text: 'HELLO WORLD 123' },
  {
    name: 'alnum-full-charset',
    text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 $%*+-./:',
  },
  { name: 'alnum-digits', text: '01234567890123456789' },
  { name: 'utf8-cafe-zurich', text: 'Café Zürich — résumé' },
  { name: 'utf8-kanji-zasshi', text: '写真雑誌' },
  { name: 'utf8-emoji-film', text: '🎞️' },
  { name: 'utf8-emoji-mixed', text: '🎞️📷✨ Zine 雑誌 Café' },
  { name: 'utf8-multilingual', text: 'Зин 紙 Σίσυφος — café' },
  {
    name: 'utf8-long-mixed',
    text: 'Crème brûlée à Zürich — 写真と雑誌と🎞️フィルム — résumé №7',
  },
  {
    name: 'utf8-portuguese-polish',
    text: 'Zine świetne — coração & coração, ça marche!',
  },
];

// Ten ECC Q URLs whose minimal byte-mode versions are exactly 1 through 10.
const longUrlPrefix = 'https://a.b';
for (let targetVersion = 1; targetVersion <= 10; targetVersion += 1) {
  let k = 0;
  for (; k < 1000; k += 1) {
    const candidate = `${longUrlPrefix}${'q'.repeat(k)}`;
    const candidateBytes = new TextEncoder().encode(candidate);
    if (findMinimalVersion(candidateBytes, 'Q') === targetVersion) {
      specs.push({
        name: `url-q-v${targetVersion}`,
        text: candidate,
        ecc: 'Q',
      });
      break;
    }
  }
  assert.ok(
    k < 1000,
    `Could not build URL for version ${targetVersion} at ECC Q`,
  );
}

const boundaryLengths = [
  10, 14, 17, 18, 20, 21, 25, 26, 29, 32, 33, 38, 40, 41, 54, 60, 64, 70, 80,
  84, 90, 98, 100, 110, 120, 128, 154, 160, 200, 220, 240, 250, 260,
];
for (let i = 0; i < boundaryLengths.length; i += 1) {
  const len = boundaryLengths[i];
  specs.push({
    name: `boundary-bytes-${len}`,
    text: deterministicAscii(len, 0x9e3779b9 ^ (len * 2654435761)),
  });
}

assert.ok(specs.length >= 48, `Expected >= 48 case specs, got ${specs.length}`);

const cases = specs.map((spec, index) => {
  const ecc = spec.ecc ?? ECC_LEVELS[(index * 3 + Math.floor(index / 8)) % 4];
  const mask = index % 8;
  const bytes = new TextEncoder().encode(spec.text);
  assert.equal(
    new TextDecoder().decode(bytes),
    spec.text,
    'UTF-8 round-trip failed',
  );
  const utf8Hex = Buffer.from(bytes).toString('hex');
  const version = findMinimalVersion(bytes, ecc);
  assert.equal(
    autoVersionOf(bytes, ecc),
    version,
    'Auto version != minimal version',
  );
  const matrix = encodeMatrix(bytes, ecc, version, mask);
  assertFormatInfo(matrix, ecc, mask);
  assertFinderAtOrigin(matrix);
  assertJsQrDecodes(matrix, bytes, version, spec.name);
  return { name: spec.name, utf8Hex, ecc, version, mask, matrix };
});

const autoSpecs = [
  { name: 'auto-url-example', text: 'https://example.com', ecc: 'Q' },
  {
    name: 'auto-url-portfolio',
    text: 'https://rileyperalta.com/zine',
    ecc: 'M',
  },
  {
    name: 'auto-url-query',
    text: 'https://example.com/search?page=2&lang=en&view=grid',
    ecc: 'L',
  },
  { name: 'auto-ascii-tiny', text: 'Hi', ecc: 'H' },
  { name: 'auto-alnum', text: 'HELLO WORLD 123', ecc: 'Q' },
  {
    name: 'auto-ascii-medium',
    text: 'Eight pages from one sheet of paper.',
    ecc: 'M',
  },
  { name: 'auto-ascii-long', text: deterministicAscii(120, 12345), ecc: 'L' },
  {
    name: 'auto-ascii-very-long',
    text: deterministicAscii(280, 54321),
    ecc: 'M',
  },
  { name: 'auto-utf8-cafe', text: 'Café Zürich — résumé', ecc: 'Q' },
  { name: 'auto-utf8-kanji', text: '写真雑誌', ecc: 'H' },
  { name: 'auto-utf8-emoji', text: '🎞️🎞️🎞️🎞️', ecc: 'L' },
  {
    name: 'auto-utf8-mixed-long',
    text: '雑誌 🎞️ Zine Café — '.repeat(8),
    ecc: 'Q',
  },
  { name: 'auto-digits', text: '31415926535897932384626433832795', ecc: 'H' },
  { name: 'auto-symbols', text: ' %$#@!*^&()_+-=[]{};:,.<>/?\\|~` ', ecc: 'L' },
  {
    name: 'auto-accented',
    text: 'Über straße — mañana, garçon, niño!',
    ecc: 'M',
  },
  { name: 'auto-mid-200', text: deterministicAscii(200, 777), ecc: 'H' },
];

assert.ok(
  autoSpecs.length >= 12,
  `Expected >= 12 auto specs, got ${autoSpecs.length}`,
);

const auto = autoSpecs.map((spec) => {
  const bytes = new TextEncoder().encode(spec.text);
  const utf8Hex = Buffer.from(bytes).toString('hex');
  const qr = qrcode(0, spec.ecc);
  qr.addData(toBinaryString(bytes), 'Byte');
  qr.make();
  const version = (qr.getModuleCount() - 17) / 4;
  assert.equal(version, autoVersionOf(bytes, spec.ecc));
  const matrix = [];
  for (let r = 0; r < qr.getModuleCount(); r += 1) {
    let line = '';
    for (let c = 0; c < qr.getModuleCount(); c += 1) {
      line += qr.isDark(r, c) ? '1' : '0';
    }
    matrix.push(line);
  }
  assert.equal(matrix.length, 17 + 4 * version);
  assertFinderAtOrigin(matrix);
  assertJsQrDecodes(matrix, bytes, version, spec.name);
  return {
    name: spec.name,
    utf8Hex,
    ecc: spec.ecc,
    version,
    mask: null,
    matrix,
  };
});

// Hard distribution and coverage gates.
assert.ok(cases.length >= 48, 'cases.length must be >= 48');
const eccCounts = { L: 0, M: 0, Q: 0, H: 0 };
const maskCounts = [0, 0, 0, 0, 0, 0, 0, 0];
const versionsSeen = new Set();
for (const c of cases) {
  eccCounts[c.ecc] += 1;
  maskCounts[c.mask] += 1;
  versionsSeen.add(c.version);
}
for (const ecc of ECC_LEVELS) {
  assert.ok(eccCounts[ecc] > 0, `Missing ECC ${ecc}`);
  assert.ok(
    eccCounts[ecc] >= 8,
    `ECC ${ecc} under-represented: ${eccCounts[ecc]}`,
  );
}
for (let m = 0; m < 8; m += 1) {
  assert.ok(maskCounts[m] >= 5, `Mask ${m} count ${maskCounts[m]} < 5`);
}
for (let v = 1; v <= 10; v += 1) {
  assert.ok(versionsSeen.has(v), `Version ${v} not represented in cases`);
}
const autoVersions = new Set(auto.map((a) => a.version));

const fixture = {
  generator: `qrcode-generator@${QRCODE_GENERATOR_VERSION}`,
  decoder: `jsqr@${JSQR_VERSION}`,
  border: 0,
  mode: 'byte',
  boostEcc: false,
  cases,
  auto,
};

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const outPath = resolve(repoRoot, 'tests', 'fixtures', 'qr-golden.json');
mkdirSync(dirname(outPath), { recursive: true });
const jsonText = `${JSON.stringify(fixture, null, 2)}\n`;
writeFileSync(outPath, jsonText, 'utf8');

console.log(`Wrote ${outPath} (${Buffer.byteLength(jsonText)} bytes)`);
console.log(
  `cases: ${cases.length}, auto: ${auto.length} (all jsQR decode-verified)`,
);
console.log(`ECC counts: ${JSON.stringify(eccCounts)}`);
console.log(`Mask counts: ${JSON.stringify(maskCounts)}`);
console.log(
  `Version range cases: ${Math.min(...versionsSeen)}..${Math.max(...versionsSeen)}, auto versions: ${JSON.stringify([...autoVersions].sort((a, b) => a - b))}`,
);
