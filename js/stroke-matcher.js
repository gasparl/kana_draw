// Lenient stroke-count, movement and relative-start checks, independent of size and page placement.
(() => {
  'use strict';

  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const directionTolerance = Math.cos(85 * Math.PI / 180);
  const cleanPoints = points => Array.isArray(points)
    ? points.filter(point => point && Number.isFinite(point.x) && Number.isFinite(point.y)) : [];

  // Use arc length rather than event count: a slow finger and a fast pen should
  // produce the same result. Relative windows keep directions scale-independent.
  // Follow the broader motion over 30% of the stroke at each end. Ignore the
  // final 5% so a small terminal hook does not outweigh the finishing motion.
  function endpointDirections(points) {
    if (points.length < 2) return null;
    const cumulative = [0];
    for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + distance(points[i - 1], points[i]));
    const total = cumulative.at(-1);
    if (total < 1) return null;
    const windowLength = total * .3;
    const average = list => list.reduce((sum, point) => ({ x: sum.x + point.x / list.length, y: sum.y + point.y / list.length }), { x: 0, y: 0 });
    function directionAt(offset) {
      let segment = 1;
      const samples = Array.from({ length: 13 }, (_, i) => {
        const target = offset + windowLength * i / 12;
        while (segment < points.length - 1 && cumulative[segment] < target) segment++;
        const a = points[segment - 1], b = points[segment];
        const span = cumulative[segment] - cumulative[segment - 1];
        const t = span ? Math.min(1, (target - cumulative[segment - 1]) / span) : 0;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      });
      const start = average(samples.slice(0, 4)), end = average(samples.slice(-4));
      const x = end.x - start.x, y = end.y - start.y;
      const length = Math.hypot(x, y);
      // The wider window can legitimately curve back on itself (ね, ぬ, け).
      // Reject only near-cancelling scribbles, not ordinary curved endings.
      return length < windowLength * .15 ? null : { x: x / length, y: y / length };
    }
    return { start: directionAt(0), end: directionAt(total * .65) };
  }

  function positionWarning(drawn, reference) {
    function extent(strokes) {
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const points of strokes) for (const { x, y } of points) {
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      const width = right - left, height = bottom - top;
      // A nearly horizontal/vertical glyph should not make small cross-axis
      // differences disproportionately important.
      const floor = Math.max(width, height) * .5;
      return { x: Math.max(width, floor), y: Math.max(height, floor) };
    }
    const actualSize = extent(drawn), expectedSize = extent(reference);
    for (let first = 0; first < reference.length; first++) {
      for (let second = first + 1; second < reference.length; second++) {
        for (const axis of ['y', 'x']) {
          const expected = reference[second][0][axis] - reference[first][0][axis];
          if (Math.abs(expected) < expectedSize[axis] * .25) continue;
          const actual = drawn[second][0][axis] - drawn[first][0][axis];
          // Only flag a clear reversal. Close or level starts remain flexible,
          // and moving or resizing the whole figure cannot affect this test.
          if (actual * Math.sign(expected) >= -actualSize[axis] * .18) continue;
          const relation = axis === 'y' ? (expected > 0 ? 'below' : 'above')
            : (expected > 0 ? 'to the right of' : 'to the left of');
          return `Start stroke ${second + 1} ${relation} stroke ${first + 1}.`;
        }
      }
    }
    return '';
  }

  function directionName(direction) {
    const names = [
      'to the right', 'down and to the right', 'down', 'down and to the left',
      'to the left', 'up and to the left', 'up', 'up and to the right'
    ];
    const sector = Math.round(Math.atan2(direction.y, direction.x) / (Math.PI / 4));
    return names[(sector + 8) % 8];
  }

  function checkDrawing(strokes, template) {
    const reference = template?.strokes || [];
    if (!reference.length) return { ok: false, why: 'Compare your drawing with the handwriting references.' };
    if (strokes.length !== reference.length) {
      return { ok: false, warning: true, why: `Expected ${reference.length} stroke${reference.length === 1 ? '' : 's'}; you drew ${strokes.length}.` };
    }
    const drawnPoints = strokes.map(cleanPoints);
    const referencePoints = reference.map(stroke => cleanPoints(stroke?.points));
    for (let i = 0; i < reference.length; i++) {
      const drawn = endpointDirections(drawnPoints[i]);
      const expected = endpointDirections(referencePoints[i]);
      if (!drawn?.start || !drawn.end || !expected?.start || !expected.end) {
        return { ok: false, why: `Stroke ${i + 1} is too short or unclear. Compare it with the guide.` };
      }
      // Each stroke is compared in drawing order, within a generous 85-degree
      // cone at both ends. Absolute position and the full shape are not graded.
      for (const endpoint of ['start', 'end']) {
        if (drawn[endpoint].x * expected[endpoint].x + drawn[endpoint].y * expected[endpoint].y < directionTolerance) {
          return { ok: false, warning: true, why: `Stroke ${i + 1} usually ${endpoint}s ${directionName(expected[endpoint])}.` };
        }
      }
    }
    const position = positionWarning(drawnPoints, referencePoints);
    if (position) return { ok: false, warning: true, why: position };
    return { ok: true, why: '' };
  }

  KanaDraw.matcher = { checkDrawing };
})();
