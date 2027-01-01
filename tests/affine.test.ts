import { describe, expect, it } from 'vitest';
import {
  applyPoints,
  applyToPoint,
  identity,
  invert,
  multiply,
  rotationAboutDeg,
  rotationDeg,
  translation,
} from '../src/core/affine';
import type { Matrix } from '../src/core/affine';

function scale(sx: number, sy: number): Matrix {
  return [sx, 0, 0, sy, 0, 0];
}

function expectPointClose(
  actual: { x: number; y: number },
  expected: { x: number; y: number },
  tolerance = 1e-9,
): void {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(tolerance);
}

function expectMatrixClose(
  actual: Matrix,
  expected: Matrix,
  tolerance = 1e-9,
): void {
  for (let i = 0; i < 6; i++) {
    expect(Math.abs(actual[i] - expected[i])).toBeLessThanOrEqual(tolerance);
  }
}

describe('affine matrices', () => {
  it('identity leaves points and matrices unchanged', () => {
    expect(identity).toEqual([1, 0, 0, 1, 0, 0]);
    const point = { x: 12.5, y: -7.25 };
    expect(applyToPoint(identity, point)).toEqual(point);

    const m = multiply(translation(4, -3), rotationDeg(27));
    expectMatrixClose(multiply(identity, m), m, 0);
    expectMatrixClose(multiply(m, identity), m, 0);
  });

  it('maps Canvas transform(a, b, c, d, e, f) coordinates', () => {
    const m: Matrix = [2, 3, -1, 4, 5, -6];
    const p = { x: 7, y: -2 };
    expect(applyToPoint(m, p)).toEqual({
      x: 2 * 7 + -1 * -2 + 5,
      y: 3 * 7 + 4 * -2 + -6,
    });
  });

  it('multiply applies inner first, then outer (non-commutative)', () => {
    const t = translation(10, 5);
    const r = rotationDeg(90);
    const p = { x: 1, y: 0 };

    // translate after rotating: (1, 0) -> rotate 90 -> (0, 1) -> translate -> (10, 6)
    const rotateThenTranslate = multiply(t, r);
    expectPointClose(applyToPoint(rotateThenTranslate, p), { x: 10, y: 6 });

    // rotate after translating: (1, 0) -> translate -> (11, 5) -> rotate 90 -> (-5, 11)
    const translateThenRotate = multiply(r, t);
    expectPointClose(applyToPoint(translateThenRotate, p), { x: -5, y: 11 });

    // Order matters: the two compositions do not commute.
    expect(
      Math.abs(
        applyToPoint(rotateThenTranslate, p).x -
          applyToPoint(translateThenRotate, p).x,
      ),
    ).toBeGreaterThan(1);

    const outer = multiply(rotationDeg(31), scale(2.5, 0.75));
    const inner = multiply(translation(-8, 3), rotationDeg(-19));
    const composed = multiply(outer, inner);
    for (const sample of [
      { x: 0, y: 0 },
      { x: 3, y: -4 },
      { x: -12.5, y: 9.75 },
    ]) {
      expectPointClose(
        applyToPoint(composed, sample),
        applyToPoint(outer, applyToPoint(inner, sample)),
      );
    }
  });

  it('translation moves points by (tx, ty)', () => {
    expect(applyToPoint(translation(3.5, -2.25), { x: 10, y: 20 })).toEqual({
      x: 13.5,
      y: 17.75,
    });
    expect(translation(0, 0)).toEqual(identity);
  });

  it('rotationDeg is clockwise positive in y-down space matching Canvas rotate', () => {
    // Canvas rotate(theta): x' = cos*x - sin*y, y' = sin*x + cos*y.
    // With y pointing down, +90 deg turns +x (right) toward +y (down).
    expectPointClose(
      applyToPoint(rotationDeg(90), { x: 1, y: 0 }),
      { x: 0, y: 1 },
      1e-12,
    );
    expectPointClose(
      applyToPoint(rotationDeg(90), { x: 0, y: 1 }),
      { x: -1, y: 0 },
      1e-12,
    );
    expectPointClose(
      applyToPoint(rotationDeg(180), { x: 1, y: 2 }),
      { x: -1, y: -2 },
      1e-12,
    );
    expectMatrixClose(rotationDeg(360), identity, 1e-12);

    const deg = 33;
    const theta = (deg * Math.PI) / 180;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const p = { x: 4.2, y: -6.1 };
    expectPointClose(
      applyToPoint(rotationDeg(deg), p),
      { x: cos * p.x - sin * p.y, y: sin * p.x + cos * p.y },
      1e-12,
    );
  });

  it('rotationAboutDeg keeps the pivot fixed and rotates around it', () => {
    const pivots = [
      { x: 0, y: 0 },
      { x: 12.5, y: -40.25 },
      { x: 69.85, y: 107.95 },
      { x: -3.125, y: 250.75 },
    ];
    for (const pivot of pivots) {
      for (const deg of [-123.4, -90, 0, 37, 90, 180, 271.5]) {
        const m = rotationAboutDeg(deg, pivot.x, pivot.y);
        expectPointClose(applyToPoint(m, pivot), pivot, 1e-12);

        const expected = multiply(
          translation(pivot.x, pivot.y),
          multiply(rotationDeg(deg), translation(-pivot.x, -pivot.y)),
        );
        expectMatrixClose(m, expected, 1e-12);
      }
    }

    const aboutCenter = rotationAboutDeg(90, 10, 20);
    expectPointClose(
      applyToPoint(aboutCenter, { x: 13, y: 20 }),
      { x: 10, y: 23 },
      1e-12,
    );
  });

  it('applyPoints transforms every point and preserves order without mutating inputs', () => {
    const m = multiply(translation(5, -2), rotationDeg(90));
    const points = [
      { x: 1, y: 0 },
      { x: 0, y: 2 },
      { x: -3, y: 4 },
      { x: 10, y: -5 },
    ];
    const snapshot = points.map((p) => ({ ...p }));
    const out = applyPoints(m, points);

    expect(out).toHaveLength(points.length);
    expect(out).not.toBe(points);
    for (let i = 0; i < points.length; i++) {
      expectPointClose(out[i], applyToPoint(m, points[i]), 1e-12);
      expect(out[i]).not.toBe(points[i]);
    }
    expect(points).toEqual(snapshot);

    // Order is preserved (not reversed or sorted): distinct x outputs match input order.
    const ordered = applyPoints(translation(100, 0), [
      { x: 3, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
    expect(ordered.map((p) => p.x)).toEqual([103, 101, 102]);
    expect(applyPoints(m, [])).toEqual([]);
  });

  it('invert round-trips rotation, translation, and scale combos to identity within 1e-9', () => {
    const combos: Matrix[] = [
      translation(12.5, -8.25),
      rotationDeg(37),
      scale(2.5, 0.4),
      multiply(
        translation(40, -15),
        multiply(rotationDeg(73), scale(3.2, 0.25)),
      ),
      multiply(
        scale(-1.5, 2.75),
        multiply(translation(-9, 22), rotationDeg(-118.5)),
      ),
      rotationAboutDeg(54, 30.5, -12.25),
    ];

    for (const m of combos) {
      const inv = invert(m);
      expectMatrixClose(multiply(inv, m), identity, 1e-9);
      expectMatrixClose(multiply(m, inv), identity, 1e-9);

      for (const p of [
        { x: 0, y: 0 },
        { x: 7.5, y: -3.25 },
        { x: -100.2, y: 55.8 },
      ]) {
        expectPointClose(applyToPoint(inv, applyToPoint(m, p)), p, 1e-9);
      }
    }

    expectMatrixClose(invert(translation(5, -7)), translation(-5, 7), 1e-12);
  });

  it('invert throws Error on singular or non-invertible matrices', () => {
    const singular: Matrix[] = [
      [0, 0, 0, 0, 0, 0],
      [1, 2, 2, 4, 0, 0],
      [2, 4, 1, 2, 5, 6],
      [1, 0, 0, 0, 3, -4],
      [Number.NaN, 0, 0, 1, 0, 0],
      [Number.POSITIVE_INFINITY, 0, 0, 1, 0, 0],
    ];
    for (const m of singular) {
      expect(() => invert(m)).toThrow(Error);
    }
  });
});
