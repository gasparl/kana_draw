// Touch/pen input and pressure-sensitive brush ink. Direction hints use raw coordinates.
(() => {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function inkOutline(points, complete = true) {
    if (!points.length) return [];
    let measured = false, contactBase = null, contactAge = 0, pressure = .4, length = 0;
    const input = [];
    points.forEach((point, i) => {
      const force = Number.isFinite(point.pressure) ? clamp(point.pressure, 0, 1) : null;
      const touch = point.pointerType === 'touch';
      // Android can report 1 for unknown finger pressure; Pointer Events also
      // permits the unsupported value 0.5. Neither means "pressing hard".
      // Recognize a useful force signal as samples arrive, never by looking
      // ahead and reinterpreting the earlier part of an unfinished stroke.
      if (force !== null && force > 0 && Math.abs(force - .5) > .02
        && (point.pointerType === 'pen' || (touch && force < .99))) measured = true;
      const contact = touch && Number.isFinite(point.width) && Number.isFinite(point.height)
        && point.width > 1 && point.height > 1 ? Math.sqrt(point.width * point.height) : null;
      let speed = 0, elapsed = 8;
      if (i) {
        const previous = points[i - 1];
        const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
        length += distance;
        elapsed = Number.isFinite(point.time) && Number.isFinite(previous.time)
          ? clamp(point.time - previous.time, 1, 64) : 8;
        speed = distance / elapsed;
      }
      let target;
      if (measured && force !== null) target = clamp(force, .05, .95);
      else if (contact !== null) {
        // Contact size is only a proxy for finger pressure. Relative diameter
        // avoids making a larger finger or a different phone permanently bold.
        if (contactBase === null) contactBase = contact;
        else {
          contactAge += elapsed;
          // Let the fingertip settle on the glass before fixing the baseline;
          // its first, tiny contact patch should not make the entire line bold.
          if (contactAge < 32) contactBase = contact;
        }
        // A modest change in finger contact should be visible without needing
        // to double its diameter. Bound the response to the same light body
        // and maximum width as measured pressure, even for large contact jumps.
        target = clamp(.4 + 1.2 * Math.log2(contact / contactBase), .1, .9);
      } else target = i ? .46 - .16 * clamp(speed / .55, 0, 1) : .4;
      pressure = i ? pressure + (target - pressure) * (1 - Math.exp(-elapsed / 18)) : target;
      const previous = input.at(-1);
      // A stationary press changes the live tip, while raw samples retain their
      // timestamps and geometry for filtering and direction guidance.
      if (previous && Math.hypot(point.x - previous[0], point.y - previous[1]) <= .08) previous[2] = pressure;
      else input.push([point.x, point.y, pressure]);
    });
    const options = {
      size: 2.2, thinning: .4, smoothing: .55, streamline: .12,
      simulatePressure: false,
      // Keep the live tip at the actual pointer; only taper after release.
      last: true,
      start: { cap: true, taper: 0 },
      end: { cap: true, taper: complete ? Math.min(6, length * .18) : 0 }
    };
    if (input.length === 1) {
      // Avoid synthesizing a short diagonal for a tap: its caps make the dot
      // oversized and off-center. The outline API can draw a true round dot.
      const [x, y, pressure] = input[0];
      return KanaDraw.freehand.getStrokeOutlinePoints([{
        point: [x, y], pressure, vector: [0, 0], distance: 0, runningLength: 0
      }], options);
    }
    if (input.length === 2) {
      // The renderer's two-point shortcut interpolates only coordinates. Supply
      // a midpoint with pressure intact so quick strokes stay pressure-sensitive.
      const [a, b] = input;
      input.splice(1, 0, a.map((value, i) => (value + b[i]) / 2));
    }
    return KanaDraw.freehand.getStroke(input, options);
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
        pressure, time: event.timeStamp, pointerType,
        // Browsers reset contact geometry on release. Keep the last active
        // dimensions, just as a zero-force pointerup keeps the last pressure.
        width: event.type === 'pointerup' ? previous?.width ?? 1
          : Number.isFinite(event.width) && event.width > 1 ? event.width : 1,
        height: event.type === 'pointerup' ? previous?.height ?? 1
          : Number.isFinite(event.height) && event.height > 1 ? event.height : 1
      };
      const changed = previous && (point.pressure !== previous.pressure || point.width !== previous.width || point.height !== previous.height);
      if (!previous || Math.hypot(previous.x - point.x, previous.y - point.y) > .08 || changed) points.push(point);
    }
    function collect(event) {
      // Use the raw batch when available; the dispatch event summarizes it and
      // must not be added again as another (possibly different) pressure sample.
      const coalesced = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
      if (coalesced.length) for (const sample of coalesced) append(sample);
      else append(event);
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
