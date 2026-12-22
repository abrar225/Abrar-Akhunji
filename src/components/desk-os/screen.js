// A plane viewed off axis is a quadrilateral. Solve the projective mapping
// from a unit square, then express its coefficients in CSS pixel units.
export function fitScreen(node, points) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = points;
  const ax = x1 - x2,
    ay = y1 - y2,
    bx = x3 - x2,
    by = y3 - y2;
  const sx = x0 - x1 + x2 - x3,
    sy = y0 - y1 + y2 - y3;
  const det = ax * by - bx * ay;
  const g = (sx * by - bx * sy) / det,
    h = (ax * sy - sx * ay) / det;
  const size = node.parentElement.offsetWidth,
    w = node.offsetWidth,
    height = node.offsetHeight;
  if (!w || !height || Math.abs(det) < 1e-10) return;
  const matrix = [
    ((x1 * (1 + g) - x0) * size) / w,
    ((y1 * (1 + g) - y0) * size) / w,
    0,
    g / w,
    ((x3 * (1 + h) - x0) * size) / height,
    ((y3 * (1 + h) - y0) * size) / height,
    0,
    h / height,
    0,
    0,
    1,
    0,
    x0 * size,
    y0 * size,
    0,
    1,
  ];
  node.style.transform = 'matrix3d(' + matrix.join(',') + ')';
}
