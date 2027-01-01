import { describe, expect, it } from 'vitest';
import {
  computeImageDrawCall,
  effectivePpi,
  layoutImage,
} from '../src/core/image';
import type { ImageRotation } from '../src/core/schema';

const ROTATIONS: ImageRotation[] = [0, 90, 180, 270];

/** Canvas rotate(r) then translate(cx, cy) mapping of a local point. */
function canvasRotateAbout(
  localX: number,
  localY: number,
  cx: number,
  cy: number,
  rotationRad: number,
): { x: number; y: number } {
  const cos = Math.cos(rotationRad);
  const sin = Math.sin(rotationRad);
  return {
    x: cx + localX * cos - localY * sin,
    y: cy + localX * sin + localY * cos,
  };
}

describe('image fill blend', () => {
  const base = {
    panelWidth: 120,
    panelHeight: 80,
    imageWidth: 300,
    imageHeight: 100,
    panX: 0.4,
    panY: -0.3,
    zoom: 1.4,
  };

  it('reproduces contain at fill 0 and cover at fill 1 across rotations', () => {
    for (const rotation of ROTATIONS) {
      const contain = layoutImage({
        ...base,
        fit: 'contain',
        rotation,
      });
      const cover = layoutImage({ ...base, fit: 'cover', rotation });

      expect(layoutImage({ ...base, fit: 'cover', fill: 0, rotation })).toEqual(
        contain,
      );
      expect(
        layoutImage({ ...base, fit: 'contain', fill: 1, rotation }),
      ).toEqual(cover);
      expect(
        layoutImage({ ...base, fit: 'contain', fill: 0, rotation }),
      ).toEqual(contain);
      expect(layoutImage({ ...base, fit: 'cover', fill: 1, rotation })).toEqual(
        cover,
      );
    }
  });

  it('derives fill from fit when omitted and clamps fill to 0..1', () => {
    const baseFit = { ...base, fit: 'cover' as const };
    expect(layoutImage(baseFit)).toEqual(layoutImage({ ...baseFit, fill: 1 }));
    expect(layoutImage({ ...baseFit, fit: 'contain' })).toEqual(
      layoutImage({ ...baseFit, fit: 'contain', fill: 0 }),
    );
    expect(layoutImage({ ...baseFit, fill: -2 })).toEqual(
      layoutImage({ ...baseFit, fill: 0 }),
    );
    expect(layoutImage({ ...baseFit, fill: 5 })).toEqual(
      layoutImage({ ...baseFit, fill: 1 }),
    );
  });

  it('sits linearly between contain and cover scale at fill 0.5', () => {
    // Square 100×100 frame, 200×100 photo: contain scale = 0.5, cover scale = 1.
    const square = {
      panelWidth: 100,
      panelHeight: 100,
      imageWidth: 200,
      imageHeight: 100,
      panX: 0,
      panY: 0,
    };
    const half = layoutImage({ ...square, fit: 'contain', fill: 0.5 });

    expect(half.scale).toBe(0.75);
    expect(half.width).toBe(150);
    expect(half.height).toBe(75);
    expect(half.slackX).toBe(-50);
    expect(half.slackY).toBe(25);

    // Quarter turn swaps source to 100×200: contain 0.5, cover 1, fill 0.25 → 0.625.
    const quarter = layoutImage({
      ...square,
      fit: 'contain',
      fill: 0.25,
      rotation: 90,
    });
    expect(quarter.scale).toBe(0.625);
    expect(quarter.width).toBe(62.5);
    expect(quarter.height).toBe(125);
    expect(quarter.drawWidth).toBe(125);
    expect(quarter.drawHeight).toBe(62.5);
  });

  it('lets fill override fit when given', () => {
    const square = {
      panelWidth: 100,
      panelHeight: 100,
      imageWidth: 200,
      imageHeight: 100,
      panX: 0,
      panY: 0,
    };

    expect(layoutImage({ ...square, fit: 'cover', fill: 0.5 })).toEqual(
      layoutImage({ ...square, fit: 'contain', fill: 0.5 }),
    );
    expect(
      layoutImage({ ...square, fit: 'contain', fill: 0.5 }).scale,
    ).not.toBe(layoutImage({ ...square, fit: 'contain' }).scale);
    expect(layoutImage({ ...square, fit: 'cover', fill: 0.5 }).scale).not.toBe(
      layoutImage({ ...square, fit: 'cover' }).scale,
    );
  });

  it('multiplies fill scale by zoom', () => {
    const input = {
      panelWidth: 100,
      panelHeight: 100,
      imageWidth: 200,
      imageHeight: 100,
      fit: 'contain' as const,
      fill: 0.5,
      panX: 0,
      panY: 0,
      zoom: 2,
    };
    const layout = layoutImage(input);

    expect(layout.scale).toBe(1.5);
    expect(layout.width).toBe(300);
    expect(layout.height).toBe(150);
  });
});

describe('computeImageDrawCall', () => {
  const base = {
    panelWidth: 120,
    panelHeight: 80,
    imageWidth: 300,
    imageHeight: 100,
    fit: 'cover' as const,
    fill: 0.6,
    panX: 0.5,
    panY: -0.25,
    zoom: 1.5,
  };

  it('returns placed box, center, rotationRad, and un-squashed draw box', () => {
    for (const rotation of ROTATIONS) {
      const input = { ...base, rotation };
      const layout = layoutImage(input);
      const call = computeImageDrawCall(input);
      const quarter = rotation === 90 || rotation === 270;

      expect(call.x).toBe(layout.x);
      expect(call.y).toBe(layout.y);
      expect(call.width).toBe(layout.width);
      expect(call.height).toBe(layout.height);
      expect(call.scale).toBe(layout.scale);
      expect(call.cx).toBeCloseTo(layout.x + layout.width / 2, 12);
      expect(call.cy).toBeCloseTo(layout.y + layout.height / 2, 12);
      expect(call.rotationRad).toBeCloseTo((rotation * Math.PI) / 180, 12);

      expect(call.drawWidth).toBe(layout.drawWidth);
      expect(call.drawHeight).toBe(layout.drawHeight);
      if (quarter) {
        expect(call.drawWidth).toBeCloseTo(layout.height, 10);
        expect(call.drawHeight).toBeCloseTo(layout.width, 10);
      } else {
        expect(call.drawWidth).toBeCloseTo(layout.width, 10);
        expect(call.drawHeight).toBeCloseTo(layout.height, 10);
      }

      // Unrotated source aspect ratio survives; draw box is never squashed.
      const sourceAspect = input.imageWidth / input.imageHeight;
      expect(call.drawWidth / call.drawHeight).toBeCloseTo(sourceAspect, 12);
    }
  });

  it('equals axis-aligned draw at (x, y) when rotation is 0 or omitted', () => {
    const withZero = computeImageDrawCall({ ...base, rotation: 0 });
    const omitted = computeImageDrawCall(base);

    expect(withZero.drawWidth).toBe(withZero.width);
    expect(withZero.drawHeight).toBe(withZero.height);
    expect(withZero.rotationRad).toBe(0);
    expect(omitted).toEqual(withZero);

    // Center of the unrotated draw box coincides with (x + drawWidth/2, y + drawHeight/2).
    expect(withZero.cx - withZero.drawWidth / 2).toBeCloseTo(withZero.x, 10);
    expect(withZero.cy - withZero.drawHeight / 2).toBeCloseTo(withZero.y, 10);
  });

  it('matches legacy center-rotation of the draw rect corners within 1e-9', () => {
    for (const rotation of ROTATIONS) {
      const layout = layoutImage({ ...base, rotation });
      const call = computeImageDrawCall({ ...base, rotation });
      const halfW = call.drawWidth / 2;
      const halfH = call.drawHeight / 2;

      // Unrotated draw rect corners in panel coordinates (before ctx.rotate).
      const unrotated = [
        { x: call.cx - halfW, y: call.cy - halfH },
        { x: call.cx + halfW, y: call.cy - halfH },
        { x: call.cx + halfW, y: call.cy + halfH },
        { x: call.cx - halfW, y: call.cy + halfH },
      ];
      // Local corners passed to drawImage(-dw/2, -dh/2, dw, dh) after
      // ctx.translate(cx, cy); ctx.rotate(rotationRad) in drawImageBlock.
      const local = [
        { x: -halfW, y: -halfH },
        { x: halfW, y: -halfH },
        { x: halfW, y: halfH },
        { x: -halfW, y: halfH },
      ];

      const rotatedUnrotated = unrotated.map((p) => {
        const dx = p.x - call.cx;
        const dy = p.y - call.cy;
        const cos = Math.cos(call.rotationRad);
        const sin = Math.sin(call.rotationRad);
        return {
          x: call.cx + dx * cos - dy * sin,
          y: call.cy + dx * sin + dy * cos,
        };
      });
      const viaLegacyDraw = local.map((p) =>
        canvasRotateAbout(p.x, p.y, call.cx, call.cy, call.rotationRad),
      );

      for (let i = 0; i < 4; i += 1) {
        expect(
          Math.abs(rotatedUnrotated[i].x - viaLegacyDraw[i].x),
        ).toBeLessThan(1e-9);
        expect(
          Math.abs(rotatedUnrotated[i].y - viaLegacyDraw[i].y),
        ).toBeLessThan(1e-9);
      }

      // The rotated draw box lands exactly on the placed layout box (AABB).
      const xs = viaLegacyDraw.map((p) => p.x);
      const ys = viaLegacyDraw.map((p) => p.y);
      expect(Math.min(...xs)).toBeCloseTo(layout.x, 9);
      expect(Math.min(...ys)).toBeCloseTo(layout.y, 9);
      expect(Math.max(...xs)).toBeCloseTo(layout.x + layout.width, 9);
      expect(Math.max(...ys)).toBeCloseTo(layout.y + layout.height, 9);
    }
  });

  it('maps hand-computed corners at quarter turns', () => {
    const quarterBase = {
      panelWidth: 100,
      panelHeight: 50,
      imageWidth: 200,
      imageHeight: 50,
      fit: 'cover' as const,
      panX: 0,
      panY: 0,
    };

    // At rotation 90: swapped source 50×200 at cover scale 2 gives placed box
    // 100×400 with slackY = -350 and y = -175 (center (50, 25)). Draw box is
    // 400×100; local top-left (-200, -50) rotates to placed top-right (100, -175).
    const r90 = computeImageDrawCall({ ...quarterBase, rotation: 90 });
    expect(r90.x).toBeCloseTo(0, 10);
    expect(r90.y).toBeCloseTo(-175, 10);
    expect(r90.cx).toBeCloseTo(50, 10);
    expect(r90.cy).toBeCloseTo(25, 10);
    expect(r90.drawWidth).toBeCloseTo(400, 10);
    expect(r90.drawHeight).toBeCloseTo(100, 10);

    const topLeft = canvasRotateAbout(
      -r90.drawWidth / 2,
      -r90.drawHeight / 2,
      r90.cx,
      r90.cy,
      r90.rotationRad,
    );
    expect(topLeft.x).toBeCloseTo(100, 9);
    expect(topLeft.y).toBeCloseTo(-175, 9);
  });
});

describe('effectivePpi', () => {
  it('converts millimetres per source pixel to pixels per inch', () => {
    expect(effectivePpi(25.4 / 300)).toBeCloseTo(300, 10);
    expect(effectivePpi(25.4 / 150)).toBeCloseTo(150, 10);
    expect(effectivePpi(0.25)).toBeCloseTo(101.6, 10);
  });
});
