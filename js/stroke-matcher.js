// Forgiving geometry checks, independent of the interface.
(() => {
  'use strict';
  // Geometry helpers work in SVG coordinates, independent of screen density.
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function lengthOf(points) {
    return points.slice(1).reduce((total, point, i) => total + dist(points[i], point), 0);
  }
  function sample(points, count = 40) {
    if (!points.length) return [];
    const cumulative = [0];
    for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + dist(points[i - 1], points[i]));
    const total = cumulative[cumulative.length - 1];
    if (total < .001) return Array.from({ length: count }, () => ({ ...points[0] }));
    let segment = 1;
    return Array.from({ length: count }, (_, i) => {
      const target = total * i / (count - 1);
      while (segment < points.length - 1 && cumulative[segment] < target) segment++;
      const a = points[segment - 1], b = points[segment];
      const span = cumulative[segment] - cumulative[segment - 1];
      const t = span ? (target - cumulative[segment - 1]) / span : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    });
  }
  function boundsOf(points) {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const point of points) {
      left = Math.min(left, point.x); right = Math.max(right, point.x);
      top = Math.min(top, point.y); bottom = Math.max(bottom, point.y);
    }
    return { x: (left + right) / 2, y: (top + bottom) / 2, size: Math.max(right - left, bottom - top) };
  }

  function distanceToSegment(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const denominator = dx * dx + dy * dy;
    const t = denominator ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / denominator)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  }

  function segmentsOf(lines) {
    return lines.flatMap(points => points.length === 1 ? [[points[0], points[0]]] : points.slice(1).map((p, i) => [points[i], p]));
  }

  function coverage(points, segments, tolerance) {
    let covered = 0;
    for (const point of points) {
      if (segments.some(([a, b]) => distanceToSegment(point, a, b) <= tolerance)) covered++;
    }
    return points.length ? covered / points.length : 0;
  }

  const shapeTolerance = stroke => Math.min(8, Math.max(5, stroke.len * .28));

  function coversStroke(stroke, inkSegments) {
    const tolerance = shapeTolerance(stroke), points = stroke.points;
    if (coverage(points, inkSegments, tolerance) < .7) return false;
    // Overall overlap alone can overlook the loop in る or the tail in ン.
    // Preserve endpoints and reject long gaps within otherwise matching ink.
    if (coverage([points[0], points.at(-1)], inkSegments, tolerance * 1.5) < 1) return false;
    let gap = 0;
    for (let j = 0; j < points.length; j++) {
      if (coverage([points[j]], inkSegments, tolerance)) gap = 0;
      else if (j) gap += dist(points[j - 1], points[j]);
      if (gap > Math.max(10, tolerance * 2)) return false;
    }
    return true;
  }

  // Match consecutive pen gestures to numbered source strokes. A lift midway
  // through a stroke is fine if the next piece continues nearby; a correction can
  // also restart the current stroke. Try every valid grouping instead of greedily
  // advancing when a partial stroke looks complete.
  function checkStartsAndOrder(lines, reference) {
    const ink = lines.filter(points => lengthOf(points) >= 1);
    const failed = new Set();
    let furthest = 0;
    function match(strokeIndex, inkIndex) {
      furthest = Math.max(furthest, strokeIndex);
      if (strokeIndex === reference.length) return inkIndex === ink.length;
      if (inkIndex === ink.length) return false;
      const key = `${strokeIndex}:${inkIndex}`;
      if (failed.has(key)) return false;
      const stroke = reference[strokeIndex];
      const startTolerance = Math.min(12, Math.max(5, stroke.len * .24));
      if (dist(ink[inkIndex][0], stroke.points[0]) > startTolerance) return false;
      const continuationTolerance = Math.min(10, Math.max(4, stroke.len * .2));
      const referenceSegments = segmentsOf([stroke.points]);
      const group = [];
      for (let end = inkIndex; end < ink.length; end++) {
        if (end > inkIndex && dist(ink[end][0], ink[end - 1].at(-1)) > continuationTolerance
            && dist(ink[end][0], stroke.points[0]) > startTolerance) break;
        // Nearby start dots can belong to different strokes. The gesture must
        // also follow this particular stroke, especially for short accent marks.
        if (coverage(ink[end], referenceSegments, shapeTolerance(stroke) * 1.25) < .8) break;
        group.push(ink[end]);
        if (coversStroke(stroke, segmentsOf(group)) && match(strokeIndex + 1, end + 1)) return true;
      }
      failed.add(key);
      return false;
    }
    return match(0, 0) ? { ok: true } : {
      ok: false,
      why: `Try stroke ${Math.min(furthest + 1, reference.length)} again: start near its numbered dot and follow the stroke order.`
    };
  }

  // Check the complete drawing only when requested. Keep size and shape forgiving,
  // then check starts and order using the same alignment for the entire drawing.
  // Each component is required: a main stroke cannot hide a missing accent/kana.
  function checkDrawing(strokes, template) {
    const fail = why => ({ ok: false, why });
    const reference = template.strokes.map(stroke => stroke.points);
    const drawnLength = strokes.reduce((sum, points) => sum + lengthOf(points), 0);
    const referenceLength = template.strokes.reduce((sum, stroke) => sum + stroke.len, 0);
    if (!strokes.length || drawnLength < Math.max(3, referenceLength * .18)) return fail('Keep drawing. The hint can help you find the shape.');
    if (drawnLength > referenceLength * 2.8) return fail('Try the overall shape again. You can undo or use the hint.');
    const lines = strokes.filter(points => points.length).map(points => sample(points, Math.min(512, Math.max(2, Math.ceil(lengthOf(points) / 2) + 1))));
    const drawnBounds = boundsOf(lines.flat()), targetBounds = boundsOf(reference.flat());
    const sizeRatio = drawnBounds.size / targetBounds.size;
    if (sizeRatio < .4 || sizeRatio > 2.2) return fail('Try the overall shape again. You can undo or use the hint.');
    const scale = 1 / sizeRatio;
    const aligned = lines.map(points => points.map(p => ({
      x: (p.x - drawnBounds.x) * scale + targetBounds.x,
      y: (p.y - drawnBounds.y) * scale + targetBounds.y
    })));
    const inkSegments = segmentsOf(aligned), referenceSegments = segmentsOf(reference);
    const missing = template.strokes.some(stroke => !coversStroke(stroke, inkSegments));
    if (missing) return fail('Keep going—part of the shape is missing or needs a little adjustment.');
    if (coverage(aligned.flat(), referenceSegments, 10) < .8) return fail('Almost. Check the shape against the hint, or undo a stroke.');
    const sequence = checkStartsAndOrder(aligned, template.strokes);
    if (!sequence.ok) return sequence;
    return { ok: true, why: '' };
  }

  KanaDraw.matcher = { checkDrawing };
})();
