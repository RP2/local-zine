import { describe, expect, it } from 'vitest';
import {
  PAGE_IDS,
  SPREAD_IDS,
  SPREAD_PAGES,
  createDefaultManifestV3,
  manifestV3Schema,
} from '../src/core/schema';
import type { SpreadId, ZineManifestV3 } from '../src/core/schema';
import {
  INTERIOR_PAGES,
  isSpreadLinked,
  moveInteriorByOffset,
  swapInterior,
} from '../src/core/reorder';

function tagElement(id: string, extra: Record<string, unknown> = {}) {
  return {
    kind: 'text',
    id,
    x: 1,
    y: 2,
    width: 10,
    height: 5,
    text: id,
    fontId: 'system:mono',
    sizeMm: 3,
    color: '#ffffff',
    ...extra,
  };
}

function manifestWithTags(
  linkSpreads: readonly SpreadId[] = ['p1-p2', 'p3-p4', 'p5-p6'],
  spreadCoords?: Record<string, Record<string, unknown>>,
): ZineManifestV3 {
  const base = createDefaultManifestV3('letter');
  const pages = Object.fromEntries(
    PAGE_IDS.map((page) => [
      page,
      {
        background: base.pages[page].background,
        elements: [tagElement(`page-${page}`)],
      },
    ]),
  );
  const spreads = Object.fromEntries(
    SPREAD_IDS.map((sid) => [
      sid,
      linkSpreads.includes(sid)
        ? [tagElement(`spread-${sid}`, spreadCoords?.[sid] ?? {})]
        : [],
    ]),
  );
  return manifestV3Schema.parse({ ...base, pages, spreads });
}

function elementIds(manifest: ZineManifestV3): string[] {
  const ids: string[] = [];
  for (const page of PAGE_IDS) {
    for (const el of manifest.pages[page].elements) ids.push(el.id);
  }
  for (const sid of SPREAD_IDS) {
    for (const el of manifest.spreads[sid]) ids.push(el.id);
  }
  for (const el of manifest.coverWrap) ids.push(el.id);
  return ids;
}

describe('isSpreadLinked', () => {
  it('is true only for non-empty lists with at least one visible element', () => {
    const manifest = manifestWithTags(['p1-p2']);
    expect(isSpreadLinked(manifest, 'p1-p2')).toBe(true);
    expect(isSpreadLinked(manifest, 'p3-p4')).toBe(false);

    const hiddenOnly = manifestV3Schema.parse({
      ...manifest,
      spreads: {
        ...manifest.spreads,
        'p3-p4': [tagElement('hidden-spread', { hidden: true })],
      },
    });
    expect(isSpreadLinked(hiddenOnly, 'p3-p4')).toBe(false);
  });
});

describe('swapInterior', () => {
  it('unlinked swap moves only the two page containers', () => {
    const manifest = manifestWithTags([]);
    const before = JSON.stringify(manifest);
    const result = swapInterior(manifest, 'p1', 'p3');
    expect(result.pages.p1.elements[0].id).toBe('page-p3');
    expect(result.pages.p3.elements[0].id).toBe('page-p1');
    expect(result.pages.p2.elements[0].id).toBe('page-p2');
    expect(result.spreads).toEqual(manifest.spreads);
    expect(JSON.stringify(manifest)).toBe(before);
  });

  it('linked swap exchanges whole pair slots including spread element lists', () => {
    const coords = { x: 7, y: 3, width: 40, height: 10, rotation: 45 };
    const manifest = manifestWithTags(['p1-p2'], { 'p1-p2': coords });
    const result = swapInterior(manifest, 'p1', 'p3');
    expect(result.pages.p1.elements[0].id).toBe('page-p3');
    expect(result.pages.p2.elements[0].id).toBe('page-p4');
    expect(result.pages.p3.elements[0].id).toBe('page-p1');
    expect(result.pages.p4.elements[0].id).toBe('page-p2');
    expect(result.spreads['p3-p4'][0].id).toBe('spread-p1-p2');
    expect(result.spreads['p1-p2']).toEqual([]);
    expect(result.spreads['p3-p4'][0]).toMatchObject(coords);
  });

  it('swapping two pages inside one pair swaps only those containers', () => {
    const manifest = manifestWithTags(['p1-p2']);
    const result = swapInterior(manifest, 'p1', 'p2');
    expect(result.pages.p1.elements[0].id).toBe('page-p2');
    expect(result.pages.p2.elements[0].id).toBe('page-p1');
    expect(result.spreads).toEqual(manifest.spreads);
  });

  it('never swaps covers or no-ops', () => {
    const manifest = manifestWithTags();
    expect(swapInterior(manifest, 'front-cover', 'p1')).toBe(manifest);
    expect(swapInterior(manifest, 'back-cover', 'p1')).toBe(manifest);
    expect(swapInterior(manifest, 'p1', 'p1')).toBe(manifest);
    expect(swapInterior(manifest, 'front-cover', 'back-cover')).toBe(manifest);
  });
});

describe('moveInteriorByOffset', () => {
  it('moves within interior reading order and no-ops at ends', () => {
    const manifest = manifestWithTags(['p1-p2']);
    expect(moveInteriorByOffset(manifest, 'p1', -1)).toBe(manifest);
    expect(moveInteriorByOffset(manifest, 'p6', 1)).toBe(manifest);

    const first = moveInteriorByOffset(manifest, 'p1', 1);
    expect(first.pages.p1.elements[0].id).toBe('page-p2');
    expect(first.pages.p2.elements[0].id).toBe('page-p1');
    expect(first.spreads).toEqual(manifest.spreads);

    // p2's pair p1-p2 is linked, so crossing the pair boundary swaps pairs.
    const linkedCrossing = moveInteriorByOffset(manifest, 'p2', 1);
    expect(linkedCrossing.pages.p3.elements[0].id).toBe('page-p1');
    expect(linkedCrossing.spreads['p3-p4'][0].id).toBe('spread-p1-p2');
  });

  it('leaves covers unchanged', () => {
    const manifest = manifestWithTags();
    expect(moveInteriorByOffset(manifest, 'front-cover', 1)).toBe(manifest);
    expect(moveInteriorByOffset(manifest, 'back-cover', -1)).toBe(manifest);
  });
});

describe('seeded swap sequences preserve pairing invariants', () => {
  function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x100000000;
    };
  }

  function initialTriples(manifest: ZineManifestV3): Map<string, string> {
    const map = new Map<string, string>();
    for (const sid of SPREAD_IDS) {
      const [a, b] = SPREAD_PAGES[sid];
      if (manifest.spreads[sid].length === 0) continue;
      const triple = [
        ...[
          manifest.pages[a].elements[0].id,
          manifest.pages[b].elements[0].id,
        ].sort(),
        manifest.spreads[sid][0].id,
      ];
      map.set(sid, triple.join('|'));
    }
    return map;
  }

  function tripleSet(manifest: ZineManifestV3): Set<string> {
    const set = new Set<string>();
    for (const sid of SPREAD_IDS) {
      const [a, b] = SPREAD_PAGES[sid];
      if (manifest.spreads[sid].length === 0) continue;
      set.add(
        [
          ...[
            manifest.pages[a].elements[0].id,
            manifest.pages[b].elements[0].id,
          ].sort(),
          manifest.spreads[sid][0].id,
        ].join('|'),
      );
    }
    return set;
  }

  it('holds across 100 deterministic seeded operation sequences', () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      const rand = lcg(seed * 7919);
      const linked = SPREAD_IDS.filter((_, index) => {
        if (index === 0) return rand() < 0.5;
        return rand() < 0.5;
      });
      const manifest = manifestWithTags(linked.length > 0 ? linked : ['p1-p2']);
      const originalIds = elementIds(manifest).sort();
      const triples = initialTriples(manifest);
      const validTriples = new Set(triples.values());

      const operations: Array<
        | {
            kind: 'swap';
            from: (typeof PAGE_IDS)[number];
            to: (typeof PAGE_IDS)[number];
          }
        | { kind: 'move'; page: (typeof INTERIOR_PAGES)[number]; delta: number }
      > = [];
      for (let step = 0; step < 20; step += 1) {
        if (rand() < 0.5) {
          operations.push({
            kind: 'swap',
            from: PAGE_IDS[Math.floor(rand() * PAGE_IDS.length)],
            to: PAGE_IDS[Math.floor(rand() * PAGE_IDS.length)],
          });
        } else {
          operations.push({
            kind: 'move',
            page: INTERIOR_PAGES[Math.floor(rand() * INTERIOR_PAGES.length)],
            delta: rand() < 0.5 ? -1 : 1,
          });
        }
      }

      let current = manifest;
      for (const operation of operations) {
        current =
          operation.kind === 'swap'
            ? swapInterior(current, operation.from, operation.to)
            : moveInteriorByOffset(current, operation.page, operation.delta);
        expect(manifestV3Schema.parse(current)).toBeTruthy();
      }
      expect(elementIds(current).sort()).toEqual(originalIds);
      expect(new Set(elementIds(current)).size).toBe(originalIds.length);

      const observed = tripleSet(current);
      for (const triple of observed) {
        expect(validTriples.has(triple)).toBe(true);
      }
      expect(observed.size).toBe(validTriples.size);
    }
  });
});
