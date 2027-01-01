/**
 * Pure 2D affine transforms in y-down millimetre space, represented as
 * Canvas-compatible 6-tuples `[a, b, c, d, e, f]`:
 * `x' = a*x + c*y + e`, `y' = b*x + d*y + f`.
 */

export type Matrix = [number, number, number, number, number, number];

export const identity: Matrix = [1, 0, 0, 1, 0, 0];

/**
 * Compose two matrices so the result applies `mInner` first, then `mOuter`:
 * `apply(multiply(mOuter, mInner), p) === apply(mOuter, apply(mInner, p))`.
 */
export function multiply(mOuter: Matrix, mInner: Matrix): Matrix {
  const [a2, b2, c2, d2, e2, f2] = mOuter;
  const [a1, b1, c1, d1, e1, f1] = mInner;
  return [
    a2 * a1 + c2 * b1,
    b2 * a1 + d2 * b1,
    a2 * c1 + c2 * d1,
    b2 * c1 + d2 * d1,
    a2 * e1 + c2 * f1 + e2,
    b2 * e1 + d2 * f1 + f2,
  ];
}

export function translation(tx: number, ty: number): Matrix {
  return [1, 0, 0, 1, tx, ty];
}

/**
 * Clockwise-positive rotation in y-down mm space, matching Canvas `rotate(theta)`
 * for `theta = deg * PI / 180`: `x' = cos*x - sin*y`, `y' = sin*x + cos*y`.
 * In y-down coordinates, +90 deg maps `(1, 0)` (right) to `(0, 1)` (down).
 */
export function rotationDeg(deg: number): Matrix {
  const theta = (deg * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return [cos, sin, -sin, cos, 0, 0];
}

/** Rotate around `(cx, cy)`: `T(cx, cy) * R(deg) * T(-cx, -cy)`. */
export function rotationAboutDeg(deg: number, cx: number, cy: number): Matrix {
  return multiply(
    translation(cx, cy),
    multiply(rotationDeg(deg), translation(-cx, -cy)),
  );
}

export function applyToPoint(
  m: Matrix,
  p: { x: number; y: number },
): { x: number; y: number } {
  const [a, b, c, d, e, f] = m;
  return {
    x: a * p.x + c * p.y + e,
    y: b * p.x + d * p.y + f,
  };
}

export function applyPoints(
  m: Matrix,
  pts: Array<{ x: number; y: number }>,
): Array<{ x: number; y: number }> {
  return pts.map((p) => applyToPoint(m, p));
}

/** Invert an affine matrix. Throws `Error` when singular or non-finite. */
export function invert(m: Matrix): Matrix {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (det === 0 || !Number.isFinite(det)) {
    throw new Error('Matrix is singular and cannot be inverted.');
  }
  return [
    d / det,
    -b / det,
    -c / det,
    a / det,
    (c * f - d * e) / det,
    (b * e - a * f) / det,
  ];
}
