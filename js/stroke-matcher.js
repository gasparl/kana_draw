// A small direction reminder, not a handwriting grade.
(() => {
  'use strict';

  const neutral = () => ({ ok: true, why: 'Compare the numbered strokes below.' });
  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  // Use arc length rather than event count: a slow finger and a fast pen should
  // produce the same result. A short prefix avoids judging the rest of the shape.
  // Averaging its two ends softens small changes of direction at touchdown.
  function initialDirection(rawPoints) {
    const points = rawPoints.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (points.length < 2) return null;
    const cumulative = [0];
    for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + distance(points[i - 1], points[i]));
    const total = cumulative.at(-1);
    if (total < 1) return null;
    const prefix = Math.min(4, total * .15);
    let segment = 1;
    const samples = Array.from({ length: 13 }, (_, i) => {
      const target = prefix * i / 12;
      while (segment < points.length - 1 && cumulative[segment] < target) segment++;
      const a = points[segment - 1], b = points[segment];
      const span = cumulative[segment] - cumulative[segment - 1];
      const t = span ? (target - cumulative[segment - 1]) / span : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    });
    const average = list => list.reduce((sum, point) => ({ x: sum.x + point.x / list.length, y: sum.y + point.y / list.length }), { x: 0, y: 0 });
    const start = average(samples.slice(0, 4)), end = average(samples.slice(-4));
    const x = end.x - start.x, y = end.y - start.y;
    const length = Math.hypot(x, y);
    // An unsettled touch or a tiny loop has no clear direction to comment on.
    if (length < prefix * .3) return null;
    return { x: x / length, y: y / length };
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
    // Extra lifts, unfinished drawings and taps are for the learner to compare.
    // They never turn into a stroke-count requirement or a failed check.
    if (!reference.length || strokes.length !== reference.length) return neutral();
    let uncertain = false;
    for (let i = 0; i < reference.length; i++) {
      const drawn = initialDirection(strokes[i]);
      const expected = initialDirection(reference[i].points);
      if (!drawn || !expected) { uncertain = true; continue; }
      // A generous 75-degree cone checks only rough initial movement. Absolute
      // start position, overall size, later bends and endpoints are irrelevant.
      if (drawn.x * expected.x + drawn.y * expected.y < Math.cos(75 * Math.PI / 180)) {
        return { ok: false, why: `Stroke ${i + 1} usually starts ${directionName(expected)}.` };
      }
    }
    return uncertain ? neutral() : { ok: true, why: '' };
  }

  KanaDraw.matcher = { checkDrawing };
})();
