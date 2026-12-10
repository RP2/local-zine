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

  const baseScale =
    input.fit === 'cover'
      ? Math.max(input.panelWidth / imageWidth, input.panelHeight / imageHeight)
      : Math.min(
          input.panelWidth / imageWidth,
          input.panelHeight / imageHeight,
        );
  const scale = baseScale * zoom;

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
