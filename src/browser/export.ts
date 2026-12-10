import { exportFilename } from '../core/filename';
import { sheetPixels, sheetSizeMm } from '../core/geometry';
import { renderSheet } from '../core/render';
import type { ZineManifest } from '../core/schema';
import type { ImportedMedia } from './media';

export interface ExportResult {
  blob: Blob;
  filename: string;
}

export interface ExportOptions {
  /** Include fold and cut guides in the exported sheet. Defaults to true. */
  guides?: boolean;
}

function renderAtPrintSize(
  manifest: ZineManifest,
  media: Record<string, ImportedMedia>,
  guides: boolean,
): HTMLCanvasElement {
  const pixels = sheetPixels(manifest.paper);
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');

  renderSheet(ctx, manifest, {
    widthPx: pixels.width,
    heightPx: pixels.height,
    selected: null,
    guides: guides ? 'print' : 'none',
    media: (id) => {
      const item = media[id];
      return item
        ? { image: item.bitmap, width: item.width, height: item.height }
        : undefined;
    },
  });

  return canvas;
}

function canvasJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not create the JPG.'));
      },
      'image/jpeg',
      0.95,
    );
  });
}

export async function exportJpeg(
  manifest: ZineManifest,
  media: Record<string, ImportedMedia>,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const canvas = renderAtPrintSize(manifest, media, options.guides ?? true);
  return {
    blob: await canvasJpeg(canvas),
    filename: exportFilename(manifest.cover.title, 'jpg'),
  };
}

export async function exportPdf(
  manifest: ZineManifest,
  media: Record<string, ImportedMedia>,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const canvas = renderAtPrintSize(manifest, media, options.guides ?? true);
  const jpeg = await canvasJpeg(canvas);

  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(new Uint8Array(await jpeg.arrayBuffer()));

  const sheet = sheetSizeMm(manifest.paper);
  const width = (sheet.widthMm * 72) / 25.4;
  const height = (sheet.heightMm * 72) / 25.4;
  const page = pdf.addPage([width, height]);
  page.drawImage(image, { x: 0, y: 0, width, height });

  const bytes = (await pdf.save()).slice();
  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/pdf',
    }),
    filename: exportFilename(manifest.cover.title, 'pdf'),
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
