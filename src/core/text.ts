import type { CaptionAlign, CaptionSize, Cover } from './schema';

export const ZINE_FONTS = {
  display:
    'Impact, Haettenschweiler, "Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", "Arial Black", sans-serif',
  mono: '"Courier New", Courier, "Liberation Mono", ui-monospace, monospace',
  serif: 'Georgia, "Times New Roman", "Liberation Serif", serif',
} as const;

export interface TextContext {
  font: string;
  measureText(text: string): { width: number };
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextLine {
  text: string;
  x: number;
  y: number;
  font: string;
}

export interface TextBlock {
  bar: Rect;
  lines: TextLine[];
}

export interface CoverLayout {
  top?: TextBlock;
  author?: TextBlock;
}

export interface CaptionOptions {
  align?: CaptionAlign;
  size?: CaptionSize;
}

const CAPTION_SIZES: Record<CaptionSize, number> = {
  sm: 2.6,
  md: 3.2,
  lg: 4,
};

const PADDING = 2.8;
const AUTHOR_SIZE = 2.8;
const AUTHOR_LINE = 3.4;
const GAP = 2.5;

function widthOf(ctx: TextContext, text: string, font: string): number {
  ctx.font = font;
  return ctx.measureText(text).width;
}

export function wrapText(
  ctx: TextContext,
  text: string,
  maxWidth: number,
  font: string,
): string[] {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const lines: string[] = [];
  let line = '';

  const append = (word: string) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && widthOf(ctx, candidate, font) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  };

  for (const word of cleaned.split(' ')) {
    if (widthOf(ctx, word, font) <= maxWidth) {
      append(word);
      continue;
    }

    if (line) {
      lines.push(line);
      line = '';
    }

    let chunk = '';
    for (const char of word) {
      const candidate = chunk + char;
      if (chunk && widthOf(ctx, candidate, font) > maxWidth) {
        lines.push(chunk);
        chunk = char;
      } else {
        chunk = candidate;
      }
    }
    line = chunk;
  }

  if (line) lines.push(line);
  return lines;
}

function ellipsize(
  ctx: TextContext,
  text: string,
  maxWidth: number,
  font: string,
): string {
  if (widthOf(ctx, text, font) <= maxWidth) return text;

  let out = text;
  while (out.length > 1 && widthOf(ctx, `${out}…`, font) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export function layoutCaption(
  ctx: TextContext,
  panelWidth: number,
  panelHeight: number,
  caption: string,
  safe: number,
  options: CaptionOptions = {},
): TextBlock | undefined {
  const text = caption.trim();
  if (!text) return undefined;

  const align = options.align ?? 'left';
  const width = panelWidth - safe * 2;
  const padding = 2.4;
  const inner = width - padding * 2;
  const available = panelHeight - safe * 2;

  let size = CAPTION_SIZES[options.size ?? 'md'];
  let font = '';
  let lines: string[] = [];
  let lineHeight = 0;
  let height = 0;

  for (; size >= 1.8; size -= 0.15) {
    font = `400 ${size}px ${ZINE_FONTS.mono}`;
    lines = wrapText(ctx, text, inner, font);
    lineHeight = size * 1.3;
    height = padding * 2 + lines.length * lineHeight;
    if (height <= available) break;
  }

  if (height > available) {
    const maxLines = Math.max(
      1,
      Math.floor((available - padding * 2) / lineHeight),
    );
    lines = lines.slice(0, maxLines);
    const last = lines.length - 1;
    if (last >= 0) {
      lines[last] = ellipsize(ctx, lines[last], inner, font);
    }
    height = padding * 2 + lines.length * lineHeight;
  }

  const bar = {
    x: safe,
    y: panelHeight - safe - height,
    width,
    height,
  };

  return {
    bar,
    lines: lines.map((line, index) => {
      const lineWidth = widthOf(ctx, line, font);
      const x =
        align === 'center'
          ? bar.x + (bar.width - lineWidth) / 2
          : align === 'right'
            ? bar.x + bar.width - padding - lineWidth
            : bar.x + padding;

      return {
        text: line,
        x,
        y: bar.y + padding + index * lineHeight,
        font,
      };
    }),
  };
}

export function layoutCover(
  ctx: TextContext,
  panelWidth: number,
  panelHeight: number,
  cover: Cover,
  safe: number,
): CoverLayout {
  const title = cover.title.trim();
  const subtitle = cover.subtitle.trim();
  const author = cover.author.trim();
  if (!title && !subtitle && !author) return {};

  const width = panelWidth - safe * 2;
  const inner = width - PADDING * 2;
  const available = panelHeight - safe * 2;

  const authorFont = `400 ${AUTHOR_SIZE}px ${ZINE_FONTS.mono}`;
  const authorLines = author
    ? wrapText(ctx, author.toUpperCase(), inner, authorFont)
    : [];
  const authorHeight = authorLines.length
    ? PADDING * 2 + authorLines.length * AUTHOR_LINE
    : 0;

  let titleSize = 7.5;
  let titleLines: string[] = [];
  let subtitleSize = 0;
  let subtitleLines: string[] = [];
  let topHeight = 0;
  let titleFont = `700 ${titleSize}px ${ZINE_FONTS.display}`;
  let subtitleFont = '';

  const build = (size: number) => {
    const tFont = `700 ${size}px ${ZINE_FONTS.display}`;
    const tLines = title
      ? wrapText(ctx, title.toUpperCase(), inner, tFont)
      : [];
    const sSize = Math.max(2, size * 0.42);
    const sFont = `400 ${sSize}px ${ZINE_FONTS.mono}`;
    const sLines = subtitle
      ? wrapText(ctx, subtitle.toUpperCase(), inner, sFont)
      : [];
    const tHeight = tLines.length * size * 0.98;
    const sHeight = sLines.length
      ? sLines.length * sSize * 1.3 + (tLines.length ? GAP : 0)
      : 0;
    const h =
      tLines.length || sLines.length
        ? PADDING * 2 + tHeight + sHeight
        : 0;

    return { font: tFont, lines: tLines, sFont, sLines, sSize, height: h };
  };

  let built = build(titleSize);
  for (; titleSize >= 3; titleSize -= 0.25) {
    built = build(titleSize);
    const total = built.height + authorHeight;
    if (total + (built.height && authorHeight ? GAP : 0) <= available) {
      break;
    }
  }

  titleFont = built.font;
  titleLines = built.lines;
  subtitleFont = built.sFont;
  subtitleLines = built.sLines;
  subtitleSize = built.sSize;
  topHeight = built.height;

  // If even the smallest title cannot share the panel with the author,
  // drop the subtitle, then truncate title lines.
  if (topHeight + authorHeight + (topHeight && authorHeight ? GAP : 0) > available) {
    subtitleLines = [];
    built = build(titleSize);
    titleFont = built.font;
    titleLines = built.lines;
    topHeight = PADDING * 2 + titleLines.length * titleSize * 0.98;

    const maxTop = Math.max(
      0,
      available - authorHeight - (authorHeight ? GAP : 0),
    );
    const maxLines = Math.max(
      1,
      Math.floor((maxTop - PADDING * 2) / (titleSize * 0.98)),
    );
    if (titleLines.length > maxLines) {
      titleLines = titleLines.slice(0, maxLines);
      const last = titleLines.length - 1;
      if (last >= 0) {
        titleLines[last] = ellipsize(
          ctx,
          titleLines[last],
          inner,
          titleFont,
        );
      }
      topHeight = PADDING * 2 + titleLines.length * titleSize * 0.98;
    }
  }

  const layout: CoverLayout = {};

  if (topHeight > 0) {
    const bar = { x: safe, y: safe, width, height: topHeight };
    const lines: TextLine[] = [];
    let y = bar.y + PADDING;

    for (const text of titleLines) {
      lines.push({ text, x: bar.x + PADDING, y, font: titleFont });
      y += titleSize * 0.98;
    }

    if (subtitleLines.length) {
      y += GAP;
      for (const text of subtitleLines) {
        lines.push({ text, x: bar.x + PADDING, y, font: subtitleFont });
        y += subtitleSize * 1.3;
      }
    }

    layout.top = { bar, lines };
  }

  if (authorLines.length) {
    const bar = {
      x: safe,
      y: panelHeight - safe - authorHeight,
      width,
      height: authorHeight,
    };
    layout.author = {
      bar,
      lines: authorLines.map((text, index) => ({
        text,
        x: bar.x + (bar.width - widthOf(ctx, text, authorFont)) / 2,
        y: bar.y + PADDING + index * AUTHOR_LINE,
        font: authorFont,
      })),
    };
  }

  return layout;
}
