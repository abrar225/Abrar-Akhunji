const facets = {
  plain: ['#f7fbff', '#c3d9ec', '#8fb0cc'],
  lit: ['#ffe58a', '#f6bd3f', '#cf8a1d'],
};

/** A folded paper dart. Its tip is the exact point that clicks. */
function drawDart(scale, colors, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32 * scale;
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.translate(3, 3);
  context.scale(size, size);
  context.lineJoin = 'round';
  const shape = points => {
    context.beginPath();
    points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.closePath();
  };
  const outline = [[0, 0], [24, 9.4], [13.6, 13.6], [9.4, 24]];
  shape(outline);
  context.strokeStyle = '#f7fbff';
  context.lineWidth = 4;
  context.stroke();
  context.strokeStyle = '#102c49';
  context.lineWidth = 2.2;
  context.stroke();
  [[[0, 0], [24, 9.4], [13.6, 13.6]], [[0, 0], [13.6, 13.6], [9.4, 24]], [[0, 0], [13.6, 13.6], [10.6, 16.4]]].forEach((points, index) => {
    shape(points);
    context.fillStyle = colors[index];
    context.fill();
  });
  return canvas.toDataURL('image/png');
}

/**
 * The browser draws these as real system cursors, so the tip has no lag at all.
 * Returns values for the CSS `cursor` property.
 */
export function dartCursors() {
  const cursor = (colors, size = 1) => {
    const [single, double] = [1, 2].map(scale => drawDart(scale, colors, size));
    const sharp = `image-set(url("${single}") 1x, url("${double}") 2x) 3 3, auto`;
    return CSS.supports('cursor', sharp) ? sharp : `url("${single}") 3 3, auto`;
  };
  return { '--dart': cursor(facets.plain), '--dart-lit': cursor(facets.lit), '--dart-held': cursor(facets.lit, .84) };
}
