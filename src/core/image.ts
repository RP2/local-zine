import type { FitMode, ImageRotation } from './schema';

export interface ImageLayoutInput {
  panelWidth: number;
  panelHeight: number;
  imageWidth: number;
  imageHeight: number;
  fit: FitMode;
  panX: number;
  panY: number;
  zoom?: number;
  rotation?: ImageRotation;
  /** Blend from contain (0) to cover (1). Overrides fit when given. */
  fill?: number;
}

export interface ImageLayout {
  /** Destination rect in panel-local millimetres. */
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  /** Free space per axis. Negative when cover overflows the panel. */
  slackX: number;
  slackY: number;
  rotation: ImageRotation;
  /** Unrotated image size after scaling, for drawImage. */
  drawWidth: number;
  drawHeight: number;
}

export function clampPan(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(-1, value));
}

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(3, Math.max(1, value));
}

function normalizeRotation(value: number | undefined): ImageRotation {
  return value === 90 || value === 180 || value === 270 ? value : 0;
}

function clampFill(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Place an image inside a panel. Pan is always -1..1: -1 aligns the
 * left/top edge, +1 aligns the right/bottom edge, 0 centres.
 *
 * Cover: slack is negative, so the panel stays covered across the whole pan.
 * Contain: slack is positive, so the image stays inside the panel.
 */
export function layoutImage(input: ImageLayoutInput): ImageLayout {
  const panX = clampPan(input.panX);
  const panY = clampPan(input.panY);
  const zoom = clampZoom(input.zoom ?? 1);
  const rotation = normalizeRotation(input.rotation);
  const quarter = rotation === 90 || rotation === 270;
  const imageWidth = quarter ? input.imageHeight : input.imageWidth;
  const imageHeight = quarter ? input.imageWidth : input.imageHeight;

  const fill =
    input.fill === undefined
      ? input.fit === 'cover'
        ? 1
        : 0
      : clampFill(input.fill);
  const containScale = Math.min(
    input.panelWidth / imageWidth,
    input.panelHeight / imageHeight,
  );
  const coverScale = Math.max(
    input.panelWidth / imageWidth,
    input.panelHeight / imageHeight,
  );
  const fillScale =
    fill === 0
      ? containScale
      : fill === 1
        ? coverScale
        : containScale + (coverScale - containScale) * fill;
  const scale = fillScale * zoom;

  const width = imageWidth * scale;
  const height = imageHeight * scale;
  const slackX = input.panelWidth - width;
  const slackY = input.panelHeight - height;

  return {
    x: ((panX + 1) / 2) * slackX,
    y: ((panY + 1) / 2) * slackY,
    width,
    height,
    scale,
    slackX,
    slackY,
    rotation,
    drawWidth: quarter ? height : width,
    drawHeight: quarter ? width : height,
  };
}

export interface ImageDrawCall {
  x: number;
  y: number;
  width: number;
  height: number;
  drawWidth: number;
  drawHeight: number;
  rotationRad: number;
  cx: number;
  cy: number;
  scale: number;
}

/**
 * Draw geometry matching legacy drawImageBlock: rotate drawWidth × drawHeight
 * about (cx, cy) by rotationRad (at rotation 0, an axis-aligned draw at x, y).
 */
export function computeImageDrawCall(input: ImageLayoutInput): ImageDrawCall {
  const layout = layoutImage(input);
  return {
    x: layout.x,
    y: layout.y,
    width: layout.width,
    height: layout.height,
    drawWidth: layout.drawWidth,
    drawHeight: layout.drawHeight,
    rotationRad: (layout.rotation * Math.PI) / 180,
    cx: layout.x + layout.width / 2,
    cy: layout.y + layout.height / 2,
    scale: layout.scale,
  };
}

/** Effective pixels per inch from millimetres per source pixel. */
export function effectivePpi(scaleMmPerPx: number): number {
  return 25.4 / scaleMmPerPx;
}

export interface PanDragInput {
  panX: number;
  panY: number;
  /** Pointer movement in sheet millimetres. */
  deltaX: number;
  deltaY: number;
  slackX: number;
  slackY: number;
  rotation: 0 | 180;
}

/**
 * Pointer movement is damped so small drags do not jump the crop.
 * Landscape photos have more horizontal travel, so X is damped further.
 */
const PAN_SENSITIVITY_X = 0.5;
const PAN_SENSITIVITY_Y = 0.7;

/** Convert a pointer drag into clamped pan values. */
export function dragPan(input: PanDragInput): { panX: number; panY: number } {
  const sign = input.rotation === 180 ? -1 : 1;
  const panX =
    input.slackX === 0
      ? clampPan(input.panX)
      : clampPan(
          input.panX +
            (2 * PAN_SENSITIVITY_X * sign * input.deltaX) / input.slackX,
        );
  const panY =
    input.slackY === 0
      ? clampPan(input.panY)
      : clampPan(
          input.panY +
            (2 * PAN_SENSITIVITY_Y * sign * input.deltaY) / input.slackY,
        );

  return { panX, panY };
}
