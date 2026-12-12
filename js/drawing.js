// Touch/pen input and pressure-sensitive brush ink. Direction hints use raw coordinates.
(() => {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function inkOutline(points, complete = true) {
    if (!points.length) return [];
    // Unsupported hardware reports constant 0.5. Use measured force when it is
    // available, otherwise derive a gentle pressure change from timed velocity.
    const measured = points.some(p => p.pointerType !== 'mouse' && Number.isFinite(p.pressure)
      && p.pressure > 0 && Math.abs(p.pressure - .5) > .015);
    let pressure = measured ? clamp(points[0].pressure ?? .5, .05, 1) : .6;
    let length = 0;
    const input = points.map((point, i) => {
      if (i) {
        const previous = points[i - 1];
        const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
        length += distance;
        const elapsed = Number.isFinite(point.time) && Number.isFinite(previous.time)
          ? clamp(point.time - previous.time, 1, 64) : 8;
        const target = measured ? clamp(point.pressure ?? pressure, .05, 1)
          : .78 - .5 * clamp(distance / elapsed / .55, 0, 1);
        pressure += (target - pressure) * (1 - Math.exp(-elapsed / 24));
      }
      return [point.x, point.y, pressure];
    });
    return KanaDraw.freehand.getStroke(input, {
      size: 3.8, thinning: .62, smoothing: .55, streamline: .12,
      simulatePressure: false,
      // Keep the live tip at the actual pointer; only taper after release.
      last: true,
      start: { cap: true, taper: 0 },
      end: { cap: true, taper: complete ? Math.min(6, length * .18) : 0 }
    });
  }

  function inkPath(points, complete = true) {
    const outline = inkOutline(points, complete);
    if (!outline.length) return '';
    const pair = point => `${point[0].toFixed(2)} ${point[1].toFixed(2)}`;
    const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let path = `M${pair(midpoint(outline.at(-1), outline[0]))}`;
    for (let i = 0; i < outline.length; i++) {
      path += ` Q${pair(outline[i])} ${pair(midpoint(outline[i], outline[(i + 1) % outline.length]))}`;
    }
    return `${path} Z`;
  }

  function createInput(board, { canStart, onStart, onPaint, onEnd, onCancel }) {
    let pointer = null, pointerType = 'mouse', points = null, inverse = null, frame = null;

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
      const previous = points[points.length - 1];
      const pressure = Number.isFinite(event.pressure) && (event.type !== 'pointerup' || event.pressure > 0)
        ? clamp(event.pressure, 0, 1) : previous?.pressure ?? .5;
      const point = {
        x: clamp(x, box.x, box.x + box.width), y: clamp(y, box.y, box.y + box.height),
        pressure, time: event.timeStamp, pointerType
      };
      if (!previous || Math.hypot(previous.x - point.x, previous.y - point.y) > .08) points.push(point);
      else if (event.type !== 'pointerup') previous.pressure = pressure;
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
      pointerType = event.pointerType || 'mouse';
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
    // existing ink and discard only a gesture interrupted by that change.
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

  KanaDraw.drawing = { inkPath, inkOutline, createInput };
})();
