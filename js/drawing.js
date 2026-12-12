// Touch/pen input and display-only smoothing. Recognition receives the raw samples.
(() => {
  'use strict';

  const coordinate = value => value.toFixed(2);
  const pair = point => `${coordinate(point.x)} ${coordinate(point.y)}`;
  function smoothPath(points) {
    if (!points.length) return '';
    let path = `M${pair(points[0])}`;
    if (points.length === 1) return path;
    for (let i = 1; i < points.length - 1; i++) {
      const previous = points[i - 1], point = points[i], next = points[i + 1];
      const ax = point.x - previous.x, ay = point.y - previous.y;
      const bx = next.x - point.x, by = next.y - point.y;
      const lengths = Math.hypot(ax, ay) * Math.hypot(bx, by);
      const sharp = lengths > 0 && (ax * bx + ay * by) / lengths < .5;
      if (sharp) path += ` L${pair(point)}`;
      else path += ` Q${pair(point)} ${pair({ x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 })}`;
    }
    // Keep the tip exactly under the finger, including a fast final movement.
    return `${path} L${pair(points[points.length - 1])}`;
  }

  function createInput(board, { canStart, onStart, onPaint, onEnd, onCancel }) {
    let pointer = null, points = null, inverse = null, frame = null;

    function cancelFrame() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    }
    function schedulePaint() {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (points) onPaint(points);
      });
    }
    function release() {
      cancelFrame();
      const previous = pointer;
      pointer = null;
      points = null;
      inverse = null;
      // lostpointercapture may fire synchronously; clear state before release.
      if (previous !== null && board.hasPointerCapture(previous)) board.releasePointerCapture(previous);
    }
    function cancel(notify = true) {
      const active = points !== null;
      release();
      if (active && notify) onCancel();
    }
    function append(event) {
      const x = event.clientX * inverse.a + event.clientY * inverse.c + inverse.e;
      const y = event.clientX * inverse.b + event.clientY * inverse.d + inverse.f;
      const box = board.viewBox.baseVal;
      const point = { x: Math.max(box.x, Math.min(box.x + box.width, x)), y: Math.max(box.y, Math.min(box.y + box.height, y)) };
      const previous = points[points.length - 1];
      if (!previous || Math.hypot(previous.x - point.x, previous.y - point.y) > .08) points.push(point);
    }
    function collect(event) {
      // Feature detection keeps Safari and other browsers without coalesced
      // events on the same input path. Always include the dispatch endpoint.
      const coalesced = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
      for (const sample of coalesced) append(sample);
      append(event);
    }
    function down(event) {
      if (pointer !== null || event.isPrimary === false || event.button > 0 || !canStart()) return;
      const matrix = board.getScreenCTM();
      if (!matrix) return;
      let transform;
      try { transform = matrix.inverse(); } catch (_) { return; }
      if (![transform.a, transform.b, transform.c, transform.d, transform.e, transform.f].every(Number.isFinite)) return;
      event.preventDefault();
      inverse = transform;
      pointer = event.pointerId;
      points = [];
      append(event);
      try { board.setPointerCapture(pointer); } catch (_) { /* Synthetic pointers cannot capture. */ }
      onStart(points);
    }
    function move(event) {
      if (event.pointerId !== pointer || !points) return;
      event.preventDefault();
      collect(event);
      schedulePaint();
    }
    function up(event) {
      if (event.pointerId !== pointer || !points) return;
      event.preventDefault();
      collect(event);
      const finished = points;
      release();
      onEnd(finished);
    }
    function interrupted(event) {
      if (event.pointerId === pointer) cancel();
    }
    board.addEventListener('pointerdown', down);
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', interrupted);
    board.addEventListener('lostpointercapture', interrupted);
    board.addEventListener('contextmenu', event => event.preventDefault());
    board.addEventListener('dragstart', event => event.preventDefault());
    window.addEventListener('blur', () => cancel());
    window.addEventListener('resize', () => cancel());
    // Scrolling or rotating changes the cached coordinate transform. Preserve
    // accepted work and discard only a gesture interrupted by that change.
    window.addEventListener('scroll', () => cancel(), { passive: true, capture: true });
    window.visualViewport?.addEventListener('resize', () => cancel());
    window.visualViewport?.addEventListener('scroll', () => cancel());
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
    if (typeof ResizeObserver === 'function') {
      let previousSize = null;
      new ResizeObserver(entries => {
        const { width, height } = entries[0].contentRect;
        if (previousSize && (width !== previousSize.width || height !== previousSize.height)) cancel();
        previousSize = { width, height };
      }).observe(board);
    }

    return { cancel, get active() { return points !== null; } };
  }

  KanaDraw.drawing = { smoothPath, createInput };
})();
