import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const text = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');

const lines = text
  .split('\n')
  .map((line) => line.trimEnd())
  .filter((line) => line.trim() && !line.trimStart().startsWith('#'));

const headers = new Map<string, string>();
for (const line of lines.slice(1)) {
  const index = line.indexOf(':');
  headers.set(line.slice(0, index).trim(), line.slice(index + 1).trim());
}

const csp = headers.get('Content-Security-Policy') ?? '';
const directives = new Map(
  csp
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf(' ');
      return index === -1
        ? [part, '']
        : [part.slice(0, index), part.slice(index + 1)];
    }),
);

describe('public/_headers', () => {
  it('applies to every path', () => {
    expect(lines[0]).toBe('/*');
  });

  it('locks scripts to same-origin files', () => {
    expect(directives.get('script-src')).toBe("'self'");
    expect(directives.get('script-src')).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
  });

  it('allows the resources the app uses', () => {
    expect(directives.get('default-src')).toBe("'self'");
    expect(directives.get('img-src')).toBe("'self' blob: data:");
    expect(directives.get('style-src')).toBe("'self' 'unsafe-inline'");
    expect(directives.get('connect-src')).toBe("'self'");
    expect(directives.get('worker-src')).toBe("'self'");
    expect(directives.get('manifest-src')).toBe("'self'");
    expect(directives.get('font-src')).toBe("'self'");
    expect(directives.get('object-src')).toBe("'none'");
    expect(directives.get('frame-ancestors')).toBe("'none'");
    expect(directives.get('base-uri')).toBe("'self'");
    expect(directives.get('form-action')).toBe("'self'");
  });

  it('sets the browser hardening headers', () => {
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(headers.get('Permissions-Policy')).toBe(
      'camera=(), microphone=(), geolocation=()',
    );
  });
});
