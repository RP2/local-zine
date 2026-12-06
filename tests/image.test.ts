import { describe, expect, it } from 'vitest';
import {
  clampPan,
  clampZoom,
  dragPan,
  layoutImage,
} from '../src/core/image';

describe('image layout', () => {
  it('covers the panel and leaves no slack when aspects match', () => {
    const layout = layoutImage({
      panelWidth: 100,
      panelHeight: 50,
      imageWidth: 200,
      imageHeight: 100,
      fit: 'cover',
      panX: 0,
      panY: 0,
    });

    expect(layout.scale).toBeCloseTo(0.5, 10);
    expect(layout.width).toBeCloseTo(100, 10);
    expect(layout.height).toBeCloseTo(50, 10);
    expect(layout.x).toBeCloseTo(0, 10);
    expect(layout.y).toBeCloseTo(0, 10);
    expect(layout.slackX).toBeCloseTo(0, 10);
    expect(layout.slackY).toBeCloseTo(0, 10);
  });

  it('clamps cover pan to the image overflow', () => {
    const base = {
      panelWidth: 100,
      panelHeight: 50,
      imageWidth: 200,
      imageHeight: 50,
      fit: 'cover' as const,
      panY: 0,
    };

    const left = layoutImage({ ...base, panX: -1 });
    const centre = layoutImage({ ...base, panX: 0 });
    const right = layoutImage({ ...base, panX: 1 });

    expect(left.slackX).toBeCloseTo(-100, 10);
    expect(left.x).toBeCloseTo(0, 10);
    expect(centre.x).toBeCloseTo(-50, 10);
    expect(right.x).toBeCloseTo(-100, 10);
    expect(left.width).toBeGreaterThanOrEqual(100);
  });

  it('clamps contain pan to the free space inside the panel', () => {
    const base = {
      panelWidth: 100,
      panelHeight: 50,
      imageWidth: 100,
      imageHeight: 100,
      fit: 'contain' as const,
      panY: 0,
    };

    const left = layoutImage({ ...base, panX: -1 });
    const centre = layoutImage({ ...base, panX: 0 });
    const right = layoutImage({ ...base, panX: 1 });

    expect(left.slackX).toBeCloseTo(50, 10);
    expect(left.x).toBeCloseTo(0, 10);
    expect(centre.x).toBeCloseTo(25, 10);
    expect(right.x).toBeCloseTo(50, 10);
    expect(right.x + right.width).toBeLessThanOrEqual(100);
  });

  it('clamps pan values outside the range', () => {
    expect(clampPan(2)).toBe(1);
    expect(clampPan(-2)).toBe(-1);
    expect(clampPan(Number.NaN)).toBe(0);
  });

  it('applies zoom on top of the cover fit', () => {
    const base = {
      panelWidth: 100,
      panelHeight: 50,
      imageWidth: 200,
      imageHeight: 50,
      fit: 'cover' as const,
      panX: 0,
      panY: 0,
    };

    expect(layoutImage({ ...base, zoom: 2 })).toMatchObject({
      width: 400,
      height: 100,
      slackX: -300,
      slackY: -50,
    });
    expect(layoutImage({ ...base, zoom: 0.5 }).scale).toBeCloseTo(1, 10);
    expect(layoutImage({ ...base, zoom: 10 }).scale).toBeCloseTo(3, 10);
  });

  it('swaps the layout for a quarter-turn image', () => {
    const layout = layoutImage({
      panelWidth: 100,
      panelHeight: 50,
      imageWidth: 200,
      imageHeight: 50,
      fit: 'cover',
      panX: 0,
      panY: 0,
      rotation: 90,
    });

    expect(layout.rotation).toBe(90);
    expect(layout.width).toBeCloseTo(100, 10);
    expect(layout.height).toBeCloseTo(400, 10);
    expect(layout.drawWidth).toBeCloseTo(400, 10);
    expect(layout.drawHeight).toBeCloseTo(100, 10);
  });

  it('clamps zoom to one through three', () => {
    expect(clampZoom(0)).toBe(1);
    expect(clampZoom(2.5)).toBe(2.5);
    expect(clampZoom(9)).toBe(3);
    expect(clampZoom(Number.NaN)).toBe(1);
  });
});

describe('drag pan', () => {
  it('moves the image with the pointer for an upright panel', () => {
    const result = dragPan({
      panX: 0,
      panY: 0,
      deltaX: 25,
      deltaY: -10,
      slackX: 100,
      slackY: 50,
      rotation: 0,
    });

    expect(result.panX).toBeCloseTo(0.5, 10);
    expect(result.panY).toBeCloseTo(-0.4, 10);
  });

  it('flips the drag direction for a 180 degree panel', () => {
    const result = dragPan({
      panX: 0,
      panY: 0,
      deltaX: 25,
      deltaY: -10,
      slackX: 100,
      slackY: 50,
      rotation: 180,
    });

    expect(result.panX).toBeCloseTo(-0.5, 10);
    expect(result.panY).toBeCloseTo(0.4, 10);
  });

  it('does not pan an axis with no slack', () => {
    const result = dragPan({
      panX: 0.4,
      panY: 0,
      deltaX: 50,
      deltaY: 50,
      slackX: 0,
      slackY: 0,
      rotation: 0,
    });

    expect(result.panX).toBeCloseTo(0.4, 10);
    expect(result.panY).toBeCloseTo(0, 10);
  });

  it('clamps the result to the pan range', () => {
    const result = dragPan({
      panX: 0.9,
      panY: -0.9,
      deltaX: 1000,
      deltaY: -1000,
      slackX: 100,
      slackY: 100,
      rotation: 0,
    });

    expect(result.panX).toBe(1);
    expect(result.panY).toBe(-1);
  });
});
