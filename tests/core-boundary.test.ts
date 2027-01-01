import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const coreDir = join(repoRoot, 'src', 'core');

const coreFiles = readdirSync(coreDir)
  .filter((name) => name.endsWith('.ts'))
  .sort();

const forbiddenPatterns: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: 'document.', pattern: /\bdocument\./ },
  { label: 'window.', pattern: /\bwindow\./ },
  {
    label: "from 'svelte'",
    pattern: /(?:\bfrom\s+|\bimport\s+)['"]svelte(?:\/[^'"]*)?['"]/,
  },
  {
    label: "from 'idb'",
    pattern: /(?:\bfrom\s+|\bimport\s+)['"]idb(?:\/[^'"]*)?['"]/,
  },
  {
    label: "top-level from 'pdf-lib'",
    pattern: /(?:\bfrom\s+|\bimport\s+)['"]pdf-lib['"]/,
  },
  {
    label: "from '@pdf-lib/fontkit'",
    pattern: /(?:\bfrom\s+|\bimport\s+)['"]@pdf-lib\/fontkit['"]/,
  },
  {
    label: "from 'uqr'",
    pattern: /(?:\bfrom\s+|\bimport\s+)['"]uqr['"]/,
  },
];

describe('core boundary', () => {
  it('finds at least one src/core/*.ts file so the scan is never vacuous', () => {
    expect(
      coreFiles.length,
      `No .ts files found in ${coreDir}`,
    ).toBeGreaterThan(0);
  });

  it('keeps every src/core file free of DOM globals and forbidden imports', () => {
    const violations: string[] = [];

    for (const fileName of coreFiles) {
      const source = readFileSync(join(coreDir, fileName), 'utf8');
      for (const { label, pattern } of forbiddenPatterns) {
        if (pattern.test(source)) {
          violations.push(`src/core/${fileName}: matched ${label}`);
        }
      }
    }

    expect(
      violations,
      violations.length > 0
        ? `Core boundary violations:\n${violations.join('\n')}`
        : '',
    ).toEqual([]);
  });
});
