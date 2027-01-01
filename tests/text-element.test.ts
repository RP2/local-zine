import { describe, expect, it, vi } from 'vitest';
import type { TextElement } from '../src/core/elements';
import {
  ZINE_FONTS,
  computeCoverSizes,
  fontStringForCommand,
  graphemeClusters,
  layoutCover,
  layoutTextElement,
  measureWithSpacing,
  textFontCssFamily,
  toTextContext,
  wrapText,
} from '../src/core/text';

describe('text primitives', () => {
  it('adapts a measure callback to a mutable text context', () => {
    const measure = vi.fn(
      (text: string, fontCss: string) => text.length + fontCss.length,
    );
    const ctx = toTextContext(measure);

    ctx.font = '400 3px monospace';
    expect(ctx.measureText('abc')).toEqual({ width: 20 });
    ctx.font = '700 8px Impact';
    expect(ctx.measureText('z')).toEqual({ width: 15 });
    expect(measure).toHaveBeenNthCalledWith(1, 'abc', '400 3px monospace');
    expect(measure).toHaveBeenNthCalledWith(2, 'z', '700 8px Impact');
  });

  it('segments combining marks and emoji into grapheme clusters', () => {
    expect(graphemeClusters('e\u0301clair')).toEqual([
      'e\u0301',
      'c',
      'l',
      'a',
      'i',
      'r',
    ]);
    expect(graphemeClusters('A👨‍👩‍👧‍👦🇫🇷')).toEqual(['A', '👨‍👩‍👧‍👦', '🇫🇷']);
  });

  it('falls back to Unicode code points without Intl.Segmenter', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    try {
      expect(graphemeClusters('A😀B')).toEqual(['A', '😀', 'B']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('adds letter spacing only between clusters', () => {
    expect(measureWithSpacing([2, 3, 4], 0.5)).toBe(10);
    expect(measureWithSpacing([2], 0.5)).toBe(2);
    expect(measureWithSpacing([], 0.5)).toBe(0);
    expect(measureWithSpacing([2, 3], -0.25)).toBe(4.75);
  });

  it('builds deterministic canonical font CSS strings', () => {
    expect(
      fontStringForCommand({ fontSizeMm: 3.2, fontCssFamily: 'LZF-anton' }),
    ).toBe('400 3.2px LZF-anton');
    expect(
      fontStringForCommand({
        fontSizeMm: 4,
        fontCssFamily: '"LZF-custom"',
        weight: 700,
        style: 'italic',
      }),
    ).toBe('italic 700 4px "LZF-custom"');
    expect(
      fontStringForCommand({
        fontSizeMm: 2.8,
        fontCssFamily: 'Georgia, serif',
        weight: 500,
        style: 'normal',
      }),
    ).toBe('500 2.8px Georgia, serif');
  });

  it('maps system and loaded font ids to CSS families', () => {
    expect(textFontCssFamily('system:display')).toBe(ZINE_FONTS.display);
    expect(textFontCssFamily('system:mono')).toBe(ZINE_FONTS.mono);
    expect(textFontCssFamily('system:serif')).toBe(ZINE_FONTS.serif);
    expect(textFontCssFamily('system:sans')).toBe(ZINE_FONTS.sans);
    expect(textFontCssFamily('abc123')).toBe('LZF-abc123');
  });
});

function legacyContext() {
  return toTextContext((text, fontCss) => {
    const match = /([\d.]+)px/.exec(fontCss);
    const size = match ? Number(match[1]) : 1;
    return text.length * size * 0.55;
  });
}

describe('computeCoverSizes', () => {
  const cover = {
    title: 'Summer',
    subtitle: 'A photo zine',
    author: 'Riley',
    background: true,
  };

  it('returns legacy sizes, unmodified wraps, and identical bars', () => {
    const ctx = legacyContext();
    const sizes = computeCoverSizes(ctx, 69.85, 107.95, cover, 5);
    const legacy = layoutCover(ctx, 69.85, 107.95, cover, 5);

    expect(sizes.titleSizeMm).toBe(7.5);
    expect(sizes.subtitleSizeMm).toBe(3.15);
    expect(sizes.authorSizeMm).toBe(2.8);
    expect(sizes.titleLines).toEqual(['SUMMER']);
    expect(sizes.subtitleLines).toEqual(['A PHOTO ZINE']);
    expect(sizes.authorLines).toEqual(['RILEY']);
    expect(sizes.topBar?.x).toBe(5);
    expect(sizes.topBar?.y).toBe(5);
    expect(sizes.topBar?.width).toBeCloseTo(59.85, 10);
    expect(sizes.topBar?.height).toBeCloseTo(19.545, 10);
    expect(sizes.authorBar?.x).toBe(5);
    expect(sizes.authorBar?.y).toBe(93.95);
    expect(sizes.authorBar?.width).toBeCloseTo(59.85, 10);
    expect(sizes.authorBar?.height).toBe(9);
    expect(legacy.top?.bar).toEqual(sizes.topBar);
    expect(legacy.author?.bar).toEqual(sizes.authorBar);
  });

  it('keeps subtitle-only cover sizes finite', () => {
    const subtitleOnly = {
      title: '',
      subtitle: 'Only subtitle',
      author: '',
      background: true,
    };
    const sizes = computeCoverSizes(
      legacyContext(),
      69.85,
      107.95,
      subtitleOnly,
      5,
    );

    expect(Number.isFinite(sizes.titleSizeMm)).toBe(true);
    expect(Number.isFinite(sizes.subtitleSizeMm)).toBe(true);
    expect(sizes.titleSizeMm).toBe(7.5);
    expect(sizes.subtitleSizeMm).toBe(3.15);
    expect(sizes.titleLines).toEqual([]);
    expect(sizes.subtitleLines).toEqual(['ONLY SUBTITLE']);
    expect(sizes.authorLines).toEqual([]);
  });

  it('retains pre-drop and pre-truncation lines at the final title size', () => {
    const overflowing = {
      title: 'one two three four five six seven eight nine ten eleven twelve',
      subtitle: 'a subtitle that must be retained before the overflow drop',
      author: 'Riley',
      background: true,
    };
    const ctx = legacyContext();
    const sizes = computeCoverSizes(ctx, 40, 35, overflowing, 5);
    const legacy = layoutCover(ctx, 40, 35, overflowing, 5);
    const inner = 40 - 5 * 2 - 2.8 * 2;

    expect(sizes.titleSizeMm).toBe(2.75);
    expect(sizes.titleLines).toEqual(
      wrapText(
        ctx,
        overflowing.title.toUpperCase(),
        inner,
        `700 ${sizes.titleSizeMm}px ${ZINE_FONTS.display}`,
      ),
    );
    expect(sizes.subtitleLines).toEqual(
      wrapText(
        ctx,
        overflowing.subtitle.toUpperCase(),
        inner,
        `400 ${sizes.subtitleSizeMm}px ${ZINE_FONTS.mono}`,
      ),
    );
    expect(sizes.subtitleLines.length).toBeGreaterThan(0);
    expect(sizes.titleLines.length).toBeGreaterThan(
      legacy.top?.lines.length ?? 0,
    );
    expect(legacy.top?.bar).toEqual(sizes.topBar);
    expect(legacy.author?.bar).toEqual(sizes.authorBar);
  });
});

function makeTextElement(overrides: Partial<TextElement> = {}): TextElement {
  return {
    id: 'text1',
    kind: 'text',
    x: 0,
    y: 0,
    width: 20,
    height: 20,
    rotation: 0,
    opacity: 1,
    hidden: false,
    locked: false,
    text: 'abc',
    textTransform: 'none',
    fontId: 'system:mono',
    sizeMm: 2,
    lineHeight: 1.2,
    letterSpacingMm: 0,
    align: 'left',
    verticalAlign: 'top',
    paddingMm: 0,
    color: '#ffffff',
    background: { enabled: false, color: '#111111', opacity: 0.84 },
    outline: { enabled: false, color: '#1a1a1a', widthMm: 0.18 },
    autoFit: false,
    ...overrides,
  };
}

function elementContext() {
  return toTextContext((text, fontCss) => {
    const match = /([\d.]+)px/.exec(fontCss);
    const size = match ? Number(match[1]) : 1;
    return text.length * size * 0.5;
  });
}

describe('layoutTextElement geometry', () => {
  it('insets padding independently of background and returns the full bar', () => {
    for (const enabled of [false, true]) {
      const result = layoutTextElement(
        elementContext(),
        makeTextElement({
          width: 30,
          height: 20,
          paddingMm: 2,
          text: '',
          background: { enabled, color: '#111111', opacity: 0.84 },
        }),
      );

      expect(result.innerRect).toEqual({ x: 2, y: 2, width: 26, height: 16 });
      expect(result.barRect).toEqual({ x: 0, y: 0, width: 30, height: 20 });
      expect(result.lines).toEqual([]);
      expect(result.overflowMm).toBe(0);
      expect(result.safeMarginCrossingMm).toBe(0);
    }
  });

  it('places measured lines left, center, and right', () => {
    const xFor = (align: 'left' | 'center' | 'right') =>
      layoutTextElement(
        elementContext(),
        makeTextElement({ paddingMm: 2, align }),
      ).lines[0];

    expect(xFor('left').x).toBe(2);
    expect(xFor('center').x).toBe(8.5);
    expect(xFor('right').x).toBe(15);
    expect(xFor('left')).toEqual({
      text: 'abc',
      x: 2,
      lineTopY: 2,
      fontCss: `400 2px ${ZINE_FONTS.mono}`,
      fontSizeMm: 2,
    });
  });

  it('aligns the whole block top, middle, and bottom', () => {
    const topFor = (verticalAlign: 'top' | 'middle' | 'bottom') =>
      layoutTextElement(
        elementContext(),
        makeTextElement({
          paddingMm: 2,
          lineHeight: 1.5,
          text: 'a',
          verticalAlign,
        }),
      ).lines[0].lineTopY;

    expect(topFor('top')).toBe(2);
    expect(topFor('middle')).toBe(8.5);
    expect(topFor('bottom')).toBe(15);
  });

  it('uppercases display copy without mutating the element', () => {
    const element = makeTextElement({
      text: 'Ab cd',
      textTransform: 'uppercase',
    });
    const result = layoutTextElement(elementContext(), element);

    expect(result.lines.map((line) => line.text)).toEqual(['AB CD']);
    expect(element.text).toBe('Ab cd');
    expect(element.textTransform).toBe('uppercase');
  });

  it('preserves explicit blank lines and advances their line steps', () => {
    const result = layoutTextElement(
      elementContext(),
      makeTextElement({ text: 'a\n\nb' }),
    );

    expect(result.lines.map((line) => line.text)).toEqual(['a', '', 'b']);
    expect(result.lines.map((line) => line.lineTopY)).toEqual([0, 2.4, 4.8]);
    expect(result.lineStepMm).toBe(2.4);
  });

  it('uses an effective family override carried by the context', () => {
    const ctx = elementContext();
    ctx.fontCssFamily = 'LZF-effective';
    const result = layoutTextElement(ctx, makeTextElement());

    expect(result.lines[0].fontCss).toBe('400 2px LZF-effective');
  });
});

describe('layoutTextElement wrapping and tracking', () => {
  it('wraps words and hard-breaks overlong words without dropping text', () => {
    const words = layoutTextElement(
      elementContext(),
      makeTextElement({ text: 'ab cd', width: 3 }),
    );
    const hard = layoutTextElement(
      elementContext(),
      makeTextElement({ text: 'abcdefgh', width: 5 }),
    );

    expect(words.lines.map((line) => line.text)).toEqual(['ab', 'cd']);
    expect(hard.lines.map((line) => line.text)).toEqual(['abcde', 'fgh']);
    expect(hard.lines.map((line) => line.text).join('')).toBe('abcdefgh');
    expect(hard.lines.some((line) => line.text.includes('…'))).toBe(false);
    expect(hard.safeMarginCrossingMm).toBe(0);
  });

  it('hard-breaks between grapheme clusters rather than code units', () => {
    const ctx = toTextContext((_text, fontCss) => {
      const match = /([\d.]+)px/.exec(fontCss);
      return match ? Number(match[1]) * 0.5 : 0.5;
    });
    const result = layoutTextElement(
      ctx,
      makeTextElement({ text: 'e\u0301😀x', width: 2 }),
    );

    expect(result.lines.map((line) => line.text)).toEqual(['e\u0301😀', 'x']);
  });

  it('uses the n-minus-one tracking width for horizontal alignment', () => {
    const result = layoutTextElement(
      elementContext(),
      makeTextElement({
        width: 14,
        paddingMm: 2,
        align: 'right',
        letterSpacingMm: 0.5,
      }),
    );

    // Three 1 mm advances plus two 0.5 mm gaps give a 4 mm line.
    expect(result.lines[0].x).toBe(8);
    expect(result.safeMarginCrossingMm).toBe(0);
  });

  it('includes tracking while wrapping words and hard-breaking clusters', () => {
    const words = layoutTextElement(
      elementContext(),
      makeTextElement({
        text: 'ab cd',
        width: 4,
        letterSpacingMm: 0.5,
      }),
    );
    const hard = layoutTextElement(
      elementContext(),
      makeTextElement({
        text: 'abcd',
        width: 2.5,
        letterSpacingMm: 0.5,
      }),
    );

    expect(words.lines.map((line) => line.text)).toEqual(['ab', 'cd']);
    expect(hard.lines.map((line) => line.text)).toEqual(['ab', 'cd']);
    expect(hard.safeMarginCrossingMm).toBe(0);
  });
});

describe('layoutTextElement fit and overflow', () => {
  it('shrinks autoFit text in 0.1 mm steps until the block fits', () => {
    const result = layoutTextElement(
      elementContext(),
      makeTextElement({
        text: 'a\nb\nc',
        height: 4.5,
        lineHeight: 1,
        autoFit: true,
      }),
    );

    expect(result.fontSizeMmUsed).toBe(1.5);
    expect(result.lineStepMm).toBe(1.5);
    expect(result.overflowMm).toBe(0);
    expect(result.lines.map((line) => line.lineTopY)).toEqual([0, 1.5, 3]);
    expect(result.lines.every((line) => line.fontSizeMm === 1.5)).toBe(true);
    expect(result.lines[0].fontCss).toBe(`400 1.5px ${ZINE_FONTS.mono}`);
  });

  it('stops autoFit at 1.2 mm and reports the remaining overflow', () => {
    const result = layoutTextElement(
      elementContext(),
      makeTextElement({
        text: 'a\nb\nc',
        height: 2,
        lineHeight: 1,
        autoFit: true,
      }),
    );

    expect(result.fontSizeMmUsed).toBe(1.2);
    expect(result.lineStepMm).toBe(1.2);
    expect(result.lines).toHaveLength(3);
    expect(result.overflowMm).toBeCloseTo(1.6, 10);
    expect(result.safeMarginCrossingMm).toBeCloseTo(1.6, 10);
  });

  it('reports exact vertical overflow without autoFit or truncation', () => {
    const element = makeTextElement({
      text: 'a\nb\nc',
      height: 4,
      lineHeight: 1,
      autoFit: false,
    });
    const result = layoutTextElement(elementContext(), element);

    expect(result.fontSizeMmUsed).toBe(2);
    expect(result.lines.map((line) => line.text)).toEqual(['a', 'b', 'c']);
    expect(result.overflowMm).toBe(2);
    expect(result.safeMarginCrossingMm).toBe(2);
    expect(element.text).toBe('a\nb\nc');
  });

  it('reports a single cluster that cannot fit the inner width', () => {
    const result = layoutTextElement(
      elementContext(),
      makeTextElement({ text: 'a', width: 0.5 }),
    );

    expect(result.lines.map((line) => line.text)).toEqual(['a']);
    expect(result.overflowMm).toBe(0);
    expect(result.safeMarginCrossingMm).toBe(0.5);
  });
});
