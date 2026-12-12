// Pressure and velocity behavior of the brush; no polygon snapshot assumptions.
(async () => {
  const { inkOutline, inkPath, createInput } = KanaDraw.drawing;
  let checks = 0;
  function check(condition, name) {
    if (!condition) throw new Error(name);
    checks++;
  }
  function line({ pressure = .5, pointerType = 'touch', duration = 400, samples = 50 } = {}) {
    return Array.from({ length: samples + 1 }, (_, i) => ({
      x: 100 * i / samples, y: 30, pressure, pointerType, time: duration * i / samples
    }));
  }
  function widthAt(outline, x) {
    const intersections = [];
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length];
      if ((a[0] <= x && b[0] > x) || (b[0] <= x && a[0] > x)) {
        intersections.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
      }
    }
    return intersections.length ? Math.max(...intersections) - Math.min(...intersections) : 0;
  }
  const finite = outline => outline.length > 2 && outline.every(point => point.length === 2 && point.every(Number.isFinite));
  const bounds = outline => ({
    width: Math.max(...outline.map(point => point[0])) - Math.min(...outline.map(point => point[0])),
    height: Math.max(...outline.map(point => point[1])) - Math.min(...outline.map(point => point[1]))
  });

  const pressureWidths = {};
  for (const pointerType of ['pen', 'touch']) {
    const light = widthAt(inkOutline(line({ pointerType, pressure: .12 })), 65);
    const firm = widthAt(inkOutline(line({ pointerType, pressure: .9 })), 65);
    check(light > 0 && firm > light * 1.6, `${pointerType} measured force visibly changes width: ${light}/${firm}`);
    pressureWidths[pointerType] = { light, firm };
  }
  for (const pointerType of ['mouse', 'touch', 'pen']) {
    const slow = widthAt(inkOutline(line({ pointerType, duration: 800 })), 70);
    const fast = widthAt(inkOutline(line({ pointerType, duration: 100 })), 70);
    check(slow > fast * 1.25, `${pointerType} constant-pressure fallback responds to speed: ${slow}/${fast}`);
    const sparse = widthAt(inkOutline(line({ pointerType, duration: 800, samples: 20 })), 70);
    const dense = widthAt(inkOutline(line({ pointerType, duration: 800, samples: 100 })), 70);
    check(Math.abs(sparse - dense) / dense < .15, `${pointerType} timed fallback is stable across sample rates: ${sparse}/${dense}`);
  }
  const varying = line({ pointerType: 'pen', pressure: .12, duration: 800, samples: 100 });
  varying.forEach((point, index) => { if (index >= 45) point.pressure = .9; });
  const variedOutline = inkOutline(varying);
  check(widthAt(variedOutline, 85) > widthAt(variedOutline, 25) * 1.6, 'Force changes thickness within one stroke');

  const stroke = line({ pointerType: 'pen', pressure: .8 });
  const live = inkOutline(stroke, false), finished = inkOutline(stroke, true);
  check(widthAt(finished, 99) < widthAt(live, 99) * .65, 'Release tapers the tip');
  check(Math.abs(widthAt(finished, 55) - widthAt(live, 55)) < .1, 'Finishing preserves the body of the stroke');
  check(finite(live) && finite(finished), 'Live and released outlines are finite closed polygons');
  check(inkPath(stroke).startsWith('M') && inkPath(stroke).includes('Q') && inkPath(stroke).endsWith(' Z'), 'Ink is a smooth filled closed outline');
  check(inkOutline([]).length === 0 && inkPath([]) === '', 'An empty gesture has no ink');

  for (const pressure of [.1, .5, .9]) {
    const dot = inkOutline([{ x: 30, y: 40, pressure, pointerType: 'touch', time: 0 }]);
    const box = bounds(dot);
    check(finite(dot) && box.width > 1 && box.height > 1 && box.width / box.height > .8 && box.width / box.height < 1.25,
      `A tap produces a rounded visible dot at force ${pressure}: ${JSON.stringify(box)}`);
  }
  const corner = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 30 }, { x: 30, y: 30 }, { x: 10, y: 30 }]
    .map((point, i) => ({ ...point, pressure: .2 + i * .15, time: i * 12, pointerType: 'pen' }));
  const original = JSON.stringify(corner);
  check(finite(inkOutline(corner)) && !/NaN|Infinity/.test(inkPath(corner)), 'Corners and repeated positions stay finite');
  check(JSON.stringify(corner) === original, 'Brush rendering preserves raw input for direction guidance');

  // Isolated input surface verifies the actual event-to-brush metadata contract.
  const board = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  board.setAttribute('viewBox', '0 0 109 109');
  board.style.cssText = 'position:fixed;left:0;top:0;width:109px;height:109px;opacity:0;pointer-events:none';
  document.body.append(board);
  let captured = null, started = null, paints = 0;
  const input = createInput(board, {
    canStart: () => true,
    onStart: points => { started = points; },
    onPaint: () => { paints++; },
    onEnd: points => { captured = points; },
    onCancel: () => {}
  });
  const matrix = board.getScreenCTM();
  function pointer(type, x, pressure, time, coalesced) {
    const position = new DOMPoint(x, 25).matrixTransform(matrix);
    const event = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 431, isPrimary: true,
      pointerType: 'pen', button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: position.x, clientY: position.y, pressure
    });
    Object.defineProperty(event, 'timeStamp', { value: time });
    if (coalesced) Object.defineProperty(event, 'getCoalescedEvents', { value: () => coalesced });
    return event;
  }
  try {
    board.dispatchEvent(pointer('pointerdown', 10, .2, 100));
    check(input.active && started?.length === 1 && started[0].pointerType === 'pen' && Math.abs(started[0].pressure - .2) < .001,
      'Touchdown immediately includes measured force and pointer type');
    board.dispatchEvent(pointer('pointermove', 40, .8, 130, [pointer('pointermove', 20, .4, 110), pointer('pointermove', 30, .6, 120)]));
    board.dispatchEvent(pointer('pointerup', 50, 0, 140));
    check(!input.active && captured?.length === 5, 'Release flushes the coalesced batch and final point');
    check(captured.every((point, index) => Math.abs(point.x - (10 + index * 10)) < .001 && Math.abs(point.y - 25) < .001),
      'Coalesced samples retain their coordinates');
    check(captured.every((point, index) => Math.abs(point.pressure - [.2, .4, .6, .8, .8][index]) < .001),
      'Coalesced force is preserved and zero-force release keeps the previous pressure');
    check(captured.every((point, index) => point.time === 100 + index * 10 && point.pointerType === 'pen'),
      'Coalesced samples preserve timing and tool type');
    check(finite(inkOutline(captured)), 'Captured pointer metadata renders a valid brush stroke');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    check(paints === 0, 'Release cancels pending live paint');
  } finally {
    input.cancel(false);
    board.remove();
  }
  return { checks, pressureWidths, pressure: 'passed', velocity: 'passed', metadata: 'passed' };
})()
