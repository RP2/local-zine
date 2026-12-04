import type { FitMode } from './schema';

export interface ImageLayoutInput {
  panelWidth: number;
  panelHeight: number;
  imageWidth: number;
  imageHeight: number;
  fit: FitMode;
  panX: number;
  panY: number;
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
}

export function clampPan(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(-1, value));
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

  const scale =
    input.fit === 'cover'
      ? Math.max(
          input.panelWidth / input.imageWidth,
          input.panelHeight / input.imageHeight,
        )
      : Math.min(
          input.panelWidth / input.imageWidth,
          input.panelHeight / input.imageHeight,
        );

  const width = input.imageWidth * scale;
  const height = input.imageHeight * scale;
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

/** Convert a pointer drag into clamped pan values. */
export function dragPan(input: PanDragInput): { panX: number; panY: number } {
  const sign = input.rotation === 180 ? -1 : 1;
  const panX =
    input.slackX === 0
      ? clampPan(input.panX)
      : clampPan(
          input.panX + (2 * sign * input.deltaX) / input.slackX,
        );
  const panY =
    input.slackY === 0
      ? clampPan(input.panY)
      : clampPan(
          input.panY + (2 * sign * input.deltaY) / input.slackY,
        );

  return { panX, panY };
}
