/**
 * Piecewise-linear curve: points = [[x0, y0], [x1, y1], ...] sorted by x.
 * Values outside the range are clamped to the end points.
 */
export function makeCurve(points) {
  const pts = points.map((p) => [p[0], p[1]]);
  const fn = (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        const t = (x - x0) / (x1 - x0 || 1);
        return y0 + (y1 - y0) * t;
      }
    }
    return pts[pts.length - 1][1];
  };
  fn.points = pts;
  return fn;
}
