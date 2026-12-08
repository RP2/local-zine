import { describe, expect, it } from 'vitest';
import {
  ZINE_FONTS,
  layoutCaption,
  layoutCover,
  wrapText,
  type TextContext,
} from '../src/core/text';

class FakeText implements TextContext {
  font = '';

  measureText(text: string) {
    const match = this.font.match(/([\d.]+)px/);
    const size = match ? Number(match[1]) : 1;
    return { width: text.length * size * 0.55 };
  }
}

const PANEL_W = 69.85;
const PANEL_H = 107.95;
const SAFE = 5;

describe('text wrapping', () => {
  it('wraps words at the width', () => {
    const ctx = new FakeText();
    const font = `400 3px ${ZINE_FONTS.mono}`;
    const lines = wrapText(ctx, 'one two three four five six', 30, font);

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe('one two three four five six');
  });

  it('breaks an overlong word by characters', () => {
    const ctx = new FakeText();
    const font = `400 3px ${ZINE_FONTS.mono}`;
    const lines = wrapText(ctx, 'supercalifragilistic', 20, font);

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe('supercalifragilistic');
  });

  it('returns no lines for empty text', () => {
    expect(wrapText(new FakeText(), '   ', 100, '400 3px monospace')).toEqual(
      [],
    );
  });
});

describe('cover layout', () => {
  it('returns nothing when the cover is empty', () => {
    expect(
      layoutCover(
        new FakeText(),
        PANEL_W,
        PANEL_H,
        { title: '', subtitle: '', author: '', background: true },
        SAFE,
      ),
    ).toEqual({});
  });

  it('places the title block and author inside the safe margin', () => {
    const layout = layoutCover(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      {
        title: 'Summer',
        subtitle: 'A photo zine',
        author: 'Riley',
        background: true,
      },
      SAFE,
    );

    expect(layout.top).toBeDefined();
    expect(layout.author).toBeDefined();

    expect(layout.top!.bar.x).toBe(SAFE);
    expect(layout.top!.bar.y).toBe(SAFE);
    expect(layout.top!.bar.width).toBeCloseTo(PANEL_W - SAFE * 2, 10);

    expect(layout.author!.bar.y + layout.author!.bar.height).toBeCloseTo(
      PANEL_H - SAFE,
      10,
    );

    expect(
      layout.top!.bar.y + layout.top!.bar.height + 2.5,
    ).toBeLessThanOrEqual(layout.author!.bar.y);

    expect(layout.top!.lines.map((line) => line.text)).toContain('SUMMER');
  });

  it('shrinks and truncates a long title without overflowing', () => {
    const layout = layoutCover(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      {
        title: 'A very long title that keeps going and going and going',
        subtitle: 'With an equally long subtitle for good measure',
        author: 'Riley',
        background: true,
      },
      SAFE,
    );

    expect(layout.top).toBeDefined();
    expect(layout.top!.bar.y + layout.top!.bar.height).toBeLessThanOrEqual(
      PANEL_H - SAFE,
    );

    if (layout.author) {
      expect(layout.top!.bar.y + layout.top!.bar.height).toBeLessThanOrEqual(
        layout.author.bar.y,
      );
    }
  });
});

describe('caption layout', () => {
  it('returns nothing for an empty caption', () => {
    expect(layoutCaption(new FakeText(), PANEL_W, PANEL_H, '  ', SAFE)).toBe(
      undefined,
    );
  });

  it('bottom-aligns the caption bar inside the safe margin', () => {
    const block = layoutCaption(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      'At the lake, late afternoon.',
      SAFE,
    );

    expect(block).toBeDefined();
    expect(block!.bar.x).toBe(SAFE);
    expect(block!.bar.width).toBeCloseTo(PANEL_W - SAFE * 2, 10);
    expect(block!.bar.y + block!.bar.height).toBeCloseTo(PANEL_H - SAFE, 10);
    expect(block!.lines.length).toBeGreaterThan(0);
  });

  it('keeps a long caption inside the panel', () => {
    const block = layoutCaption(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      'word '.repeat(200),
      SAFE,
    );

    expect(block).toBeDefined();
    expect(block!.bar.y).toBeGreaterThanOrEqual(SAFE);
    expect(block!.bar.y + block!.bar.height).toBeCloseTo(PANEL_H - SAFE, 10);
  });

  it('aligns caption lines left, center, and right', () => {
    const caption = 'At the lake';
    const left = layoutCaption(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      caption,
      SAFE,
      {
        align: 'left',
      },
    )!;
    const center = layoutCaption(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      caption,
      SAFE,
      { align: 'center' },
    )!;
    const right = layoutCaption(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      caption,
      SAFE,
      { align: 'right' },
    )!;

    expect(center.lines[0].x).toBeGreaterThan(left.lines[0].x);
    expect(right.lines[0].x).toBeGreaterThan(center.lines[0].x);
  });

  it('applies the caption size preset', () => {
    const caption = 'At the lake';
    const small = layoutCaption(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      caption,
      SAFE,
      { size: 'sm' },
    )!;
    const large = layoutCaption(
      new FakeText(),
      PANEL_W,
      PANEL_H,
      caption,
      SAFE,
      { size: 'lg' },
    )!;

    expect(large.bar.height).toBeGreaterThan(small.bar.height);
    expect(large.bar.y + large.bar.height).toBeCloseTo(PANEL_H - SAFE, 10);
  });
});
