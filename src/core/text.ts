import type { TextElement } from './elements';
import type { CaptionAlign, CaptionSize, Cover } from './schema';

export const ZINE_FONTS = {
  display:
    'Impact, Haettenschweiler, "Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", "Arial Black", sans-serif',
  mono: '"Courier New", Courier, "Liberation Mono", ui-monospace, monospace',
  serif: 'Georgia, "Times New Roman", "Liberation Serif", serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
} as const;

export interface TextContext {
  font: string;
  /** Resolved family override used by display-list text layout. */
  fontCssFamily?: string;
  measureText(text: string): { width: number };
}

/** Adapt an advance-width callback to the legacy text context interface. */
export function toTextContext(
  measure: (text: string, fontCss: string) => number,
): TextContext {
  return {
    font: '',
    measureText(this: TextContext, text: string) {
      return { width: measure(text, this.font) };
    },
  };
}

/** Split text into user-perceived characters, with a code-point fallback. */
export function graphemeClusters(text: string): string[] {
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, {
      granularity: 'grapheme',
    });
    return Array.from(segmenter.segment(text), ({ segment }) => segment);
  }
  return Array.from(text);
}

/** Sum advances and add tracking between, never after, grapheme clusters. */
export function measureWithSpacing(
  clusterWidths: number[],
  letterSpacingMm: number,
): number {
  let width = 0;
  for (const clusterWidth of clusterWidths) width += clusterWidth;
  return width + Math.max(0, clusterWidths.length - 1) * letterSpacingMm;
}

/** Build the exact font CSS string shared by measurement and drawing. */
export function fontStringForCommand(cmd: {
  fontSizeMm: number;
  fontCssFamily: string;
  weight?: number;
  style?: string;
}): string {
  const { weight = 400, style = 'normal', fontSizeMm, fontCssFamily } = cmd;
  return `${style === 'italic' ? 'italic ' : ''}${weight} ${fontSizeMm}px ${fontCssFamily}`;
}

/** Resolve legacy system stacks and the internal family of loaded faces. */
export function textFontCssFamily(fontId: string): string {
  if (fontId === 'system:display') return ZINE_FONTS.display;
  if (fontId === 'system:mono') return ZINE_FONTS.mono;
  if (fontId === 'system:serif') return ZINE_FONTS.serif;
  if (fontId === 'system:sans') return ZINE_FONTS.sans;
  return `LZF-${fontId}`;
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

export interface TextElementLayoutLine {
  text: string;
  x: number;
  lineTopY: number;
  fontCss: string;
  fontSizeMm: number;
}

export interface TextElementLayout {
  innerRect: Rect;
  barRect: Rect;
  lines: TextElementLayoutLine[];
  fontSizeMmUsed: number;
  lineStepMm: number;
  overflowMm: number;
  /** Maximum line-box distance outside innerRect; zero when contained. */
  safeMarginCrossingMm: number;
}

function elementLineWidth(
  ctx: TextContext,
  text: string,
  fontCss: string,
  letterSpacingMm: number,
): number {
  const widths = graphemeClusters(text).map((cluster) =>
    widthOf(ctx, cluster, fontCss),
  );
  return measureWithSpacing(widths, letterSpacingMm);
}

function wrapElementParagraph(
  ctx: TextContext,
  paragraph: string,
  maxWidth: number,
  fontCss: string,
  letterSpacingMm: number,
): string[] {
  const cleaned = paragraph.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [''];

  const measure = (text: string) =>
    elementLineWidth(ctx, text, fontCss, letterSpacingMm);
  const lines: string[] = [];
  let line = '';
  const append = (word: string) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && measure(candidate) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  };

  for (const word of cleaned.split(' ')) {
    if (measure(word) <= maxWidth) {
      append(word);
      continue;
    }
    if (line) {
      lines.push(line);
      line = '';
    }
    let chunk = '';
    for (const cluster of graphemeClusters(word)) {
      const candidate = chunk + cluster;
      if (chunk && measure(candidate) > maxWidth) {
        lines.push(chunk);
        chunk = cluster;
      } else {
        chunk = candidate;
      }
    }
    line = chunk;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Lay out display-copy text without clipping, dropping, or ellipsizing it.
 * Text uses weight 400; callers may set ctx.fontCssFamily to the effective face.
 * Tracking is included in every wrap and alignment measurement.
 */
export function layoutTextElement(
  ctx: TextContext,
  textEl: TextElement,
): TextElementLayout {
  const padding = textEl.paddingMm;
  const innerRect = {
    x: padding,
    y: padding,
    width: textEl.width - 2 * padding,
    height: textEl.height - 2 * padding,
  };
  const barRect = { x: 0, y: 0, width: textEl.width, height: textEl.height };
  const fontCssFamily = ctx.fontCssFamily ?? textFontCssFamily(textEl.fontId);
  const displayText =
    textEl.textTransform === 'uppercase'
      ? textEl.text.toUpperCase()
      : textEl.text;
  const layoutAtSize = (fontSizeMm: number) => {
    const fontCss = fontStringForCommand({
      weight: 400,
      fontSizeMm,
      fontCssFamily,
    });
    const texts = textEl.text
      ? displayText
          .split('\n')
          .flatMap((paragraph) =>
            wrapElementParagraph(
              ctx,
              paragraph,
              innerRect.width,
              fontCss,
              textEl.letterSpacingMm,
            ),
          )
      : [];
    const lineWidths = texts.map((text) =>
      elementLineWidth(ctx, text, fontCss, textEl.letterSpacingMm),
    );
    const lineStepMm = fontSizeMm * textEl.lineHeight;
    return {
      fontCss,
      texts,
      lineWidths,
      lineStepMm,
      blockHeight: texts.length * lineStepMm,
    };
  };

  let fontSizeMmUsed = textEl.sizeMm;
  let sized = layoutAtSize(fontSizeMmUsed);
  if (textEl.autoFit && textEl.text) {
    for (
      let step = 1;
      sized.blockHeight > innerRect.height && fontSizeMmUsed > 1.2;
      step += 1
    ) {
      fontSizeMmUsed = Math.max(1.2, textEl.sizeMm - step / 10);
      sized = layoutAtSize(fontSizeMmUsed);
    }
  }
  const { fontCss, texts, lineWidths, lineStepMm, blockHeight } = sized;
  const blockTop =
    textEl.verticalAlign === 'middle'
      ? innerRect.y + (innerRect.height - blockHeight) / 2
      : textEl.verticalAlign === 'bottom'
        ? innerRect.y + innerRect.height - blockHeight
        : innerRect.y;
  const lines = texts.map((text, index) => {
    const lineWidth = lineWidths[index];
    const x =
      textEl.align === 'center'
        ? innerRect.x + (innerRect.width - lineWidth) / 2
        : textEl.align === 'right'
          ? innerRect.x + innerRect.width - lineWidth
          : innerRect.x;
    return {
      text,
      x,
      lineTopY: blockTop + index * lineStepMm,
      fontCss,
      fontSizeMm: fontSizeMmUsed,
    };
  });
  let safeMarginCrossingMm = 0;
  for (const [index, line] of lines.entries()) {
    const lineWidth = lineWidths[index];
    safeMarginCrossingMm = Math.max(
      safeMarginCrossingMm,
      innerRect.x - line.x,
      line.x + lineWidth - (innerRect.x + innerRect.width),
      innerRect.y - line.lineTopY,
      line.lineTopY + lineStepMm - (innerRect.y + innerRect.height),
    );
  }
  return {
    innerRect,
    barRect,
    lines,
    fontSizeMmUsed,
    lineStepMm,
    overflowMm: textEl.text ? Math.max(0, blockHeight - innerRect.height) : 0,
    safeMarginCrossingMm: Math.max(0, safeMarginCrossingMm),
  };
}

export interface CoverSizes {
  /** Final loop variable; wrapped title lines use this exact size. */
  titleSizeMm: number;
  subtitleSizeMm: number;
  authorSizeMm: number;
  /** Wrapped before overflow subtitle dropping or title truncation. */
  titleLines: string[];
  subtitleLines: string[];
  authorLines: string[];
  /** Bars match the final legacy presentation, including truncation. */
  topBar?: Rect;
  authorBar?: Rect;
}

function truncateCoverTitle(
  ctx: TextContext,
  titleLines: string[],
  titleSize: number,
  inner: number,
  available: number,
  authorHeight: number,
): { lines: string[]; height: number } {
  const titleFont = `700 ${titleSize}px ${ZINE_FONTS.display}`;
  let lines = titleLines;
  let height = PADDING * 2 + lines.length * titleSize * 0.98;
  const maxTop = Math.max(
    0,
    available - authorHeight - (authorHeight ? GAP : 0),
  );
  const maxLines = Math.max(
    1,
    Math.floor((maxTop - PADDING * 2) / (titleSize * 0.98)),
  );
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    const last = lines.length - 1;
    if (last >= 0) {
      lines[last] = ellipsize(ctx, lines[last], inner, titleFont);
    }
    height = PADDING * 2 + lines.length * titleSize * 0.98;
  }
  return { lines, height };
}

/** Run legacy cover sizing while retaining its pre-presentation line arrays. */
export function computeCoverSizes(
  ctx: TextContext,
  panelWidth: number,
  panelHeight: number,
  cover: Cover,
  safe: number,
): CoverSizes {
  const title = cover.title.trim();
  const subtitle = cover.subtitle.trim();
  const author = cover.author.trim();
  if (!title && !subtitle && !author) {
    return {
      titleSizeMm: 7.5,
      subtitleSizeMm: Math.max(2, 7.5 * 0.42),
      authorSizeMm: AUTHOR_SIZE,
      titleLines: [],
      subtitleLines: [],
      authorLines: [],
    };
  }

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

  const build = (size: number) => {
    const font = `700 ${size}px ${ZINE_FONTS.display}`;
    const lines = title ? wrapText(ctx, title.toUpperCase(), inner, font) : [];
    const sSize = Math.max(2, size * 0.42);
    const sFont = `400 ${sSize}px ${ZINE_FONTS.mono}`;
    const sLines = subtitle
      ? wrapText(ctx, subtitle.toUpperCase(), inner, sFont)
      : [];
    const tHeight = lines.length * size * 0.98;
    const sHeight = sLines.length
      ? sLines.length * sSize * 1.3 + (lines.length ? GAP : 0)
      : 0;
    const height =
      lines.length || sLines.length ? PADDING * 2 + tHeight + sHeight : 0;
    return { font, lines, sFont, sLines, sSize, height };
  };

  let titleSize = 7.5;
  let built = build(titleSize);
  for (; titleSize >= 3; titleSize -= 0.25) {
    built = build(titleSize);
    const total = built.height + authorHeight;
    if (total + (built.height && authorHeight ? GAP : 0) <= available) {
      break;
    }
  }

  const overflow =
    built.height + authorHeight + (built.height && authorHeight ? GAP : 0) >
    available;
  const finalBuild = overflow ? build(titleSize) : built;
  let topHeight = finalBuild.height;
  if (overflow) {
    topHeight = truncateCoverTitle(
      ctx,
      finalBuild.lines,
      titleSize,
      inner,
      available,
      authorHeight,
    ).height;
  }

  const result: CoverSizes = {
    titleSizeMm: titleSize,
    subtitleSizeMm: finalBuild.sSize,
    authorSizeMm: AUTHOR_SIZE,
    titleLines: finalBuild.lines,
    subtitleLines: finalBuild.sLines,
    authorLines,
  };
  if (topHeight > 0) {
    result.topBar = { x: safe, y: safe, width, height: topHeight };
  }
  if (authorLines.length) {
    result.authorBar = {
      x: safe,
      y: panelHeight - safe - authorHeight,
      width,
      height: authorHeight,
    };
  }
  return result;
}

export function layoutCover(
  ctx: TextContext,
  panelWidth: number,
  panelHeight: number,
  cover: Cover,
  safe: number,
): CoverLayout {
  if (!cover.title.trim() && !cover.subtitle.trim() && !cover.author.trim()) {
    return {};
  }

  const inner = panelWidth - safe * 2 - PADDING * 2;
  const available = panelHeight - safe * 2;
  const sizes = computeCoverSizes(ctx, panelWidth, panelHeight, cover, safe);
  const {
    titleSizeMm: titleSize,
    subtitleSizeMm: subtitleSize,
    authorLines,
  } = sizes;
  const titleFont = `700 ${titleSize}px ${ZINE_FONTS.display}`;
  const subtitleFont = `400 ${subtitleSize}px ${ZINE_FONTS.mono}`;
  const authorFont = `400 ${AUTHOR_SIZE}px ${ZINE_FONTS.mono}`;
  const authorHeight = authorLines.length
    ? PADDING * 2 + authorLines.length * AUTHOR_LINE
    : 0;
  let titleLines = sizes.titleLines;
  let subtitleLines = sizes.subtitleLines;
  const titleHeight = titleLines.length * titleSize * 0.98;
  const subtitleHeight = subtitleLines.length
    ? subtitleLines.length * subtitleSize * 1.3 + (titleLines.length ? GAP : 0)
    : 0;
  let topHeight =
    titleLines.length || subtitleLines.length
      ? PADDING * 2 + titleHeight + subtitleHeight
      : 0;

  // A different final bar height identifies the legacy overflow presentation.
  if (topHeight !== (sizes.topBar?.height ?? 0)) {
    subtitleLines = [];
    const truncated = truncateCoverTitle(
      ctx,
      titleLines,
      titleSize,
      inner,
      available,
      authorHeight,
    );
    titleLines = truncated.lines;
    topHeight = truncated.height;
  }

  const layout: CoverLayout = {};
  if (topHeight > 0 && sizes.topBar) {
    const bar = sizes.topBar;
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

  if (authorLines.length && sizes.authorBar) {
    const bar = sizes.authorBar;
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
