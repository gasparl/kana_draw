// Lenient stroke-count and movement checks, independent of placement and size.
(() => {
  'use strict';

  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const directionTolerance = Math.cos(75 * Math.PI / 180);

  // Use arc length rather than event count: a slow finger and a fast pen should
  // produce the same result. Relative windows keep directions scale-independent.
  // Average the first/last 15% to soften touchdown and lift-off jitter without
  // judging the middle of the stroke or requiring precise endpoint positions.
  function endpointDirections(rawPoints) {
    const points = rawPoints.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (points.length < 2) return null;
    const cumulative = [0];
    for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + distance(points[i - 1], points[i]));
    const total = cumulative.at(-1);
    if (total < 1) return null;
    const windowLength = total * .15;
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
      // Taps and unsettled loops cannot provide a reliable direction match.
      return length < windowLength * .3 ? null : { x: x / length, y: y / length };
    }
    return { start: directionAt(0), end: directionAt(total - windowLength) };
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
    for (let i = 0; i < reference.length; i++) {
      const drawn = endpointDirections(strokes[i]);
      const expected = endpointDirections(reference[i].points);
      if (!drawn?.start || !drawn.end || !expected?.start || !expected.end) {
        return { ok: false, why: `Stroke ${i + 1} is too short or unclear. Compare it with the guide.` };
      }
      // Each stroke is compared in drawing order, within a generous 75-degree
      // cone at both ends. Absolute position and the full shape are not graded.
      for (const endpoint of ['start', 'end']) {
        if (drawn[endpoint].x * expected[endpoint].x + drawn[endpoint].y * expected[endpoint].y < directionTolerance) {
          return { ok: false, warning: true, why: `Stroke ${i + 1} usually ${endpoint}s ${directionName(expected[endpoint])}.` };
        }
      }
    }
    return { ok: true, why: '' };
  }

  KanaDraw.matcher = { checkDrawing };
})();
