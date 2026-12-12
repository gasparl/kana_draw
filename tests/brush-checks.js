// Pressure and velocity behavior of the brush; no polygon snapshot assumptions.
(async () => {
  const { inkOutline, inkPath, createInput } = KanaDraw.drawing;
  let checks = 0;
  function check(condition, name) {
    if (!condition) throw new Error(name);
    checks++;
  }
  function line({ pressure = .5, pointerType = 'touch', duration = 400, samples = 50, width = 1, height = 1 } = {}) {
    return Array.from({ length: samples + 1 }, (_, i) => ({
      x: 100 * i / samples, y: 30, pressure, pointerType, width, height, time: duration * i / samples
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
    const sparseLight = widthAt(inkOutline(line({ pointerType, pressure: .12, samples: 1 })), 50);
    const sparseFirm = widthAt(inkOutline(line({ pointerType, pressure: .9, samples: 1 })), 50);
    check(sparseFirm > sparseLight * 1.6 && sparseFirm <= 3.15,
      `${pointerType} two-coordinate gestures retain their force: ${sparseLight}/${sparseFirm}`);
  }
  for (const pointerType of ['mouse', 'touch']) {
    const slow = widthAt(inkOutline(line({ pointerType, duration: 800 })), 70);
    const fast = widthAt(inkOutline(line({ pointerType, duration: 100 })), 70);
    check(slow > fast * 1.04 && slow < fast * 1.35,
      `${pointerType} constant-pressure fallback varies subtly with speed: ${slow}/${fast}`);
    const sparse = widthAt(inkOutline(line({ pointerType, duration: 800, samples: 20 })), 70);
    const dense = widthAt(inkOutline(line({ pointerType, duration: 800, samples: 100 })), 70);
    check(Math.abs(sparse - dense) / dense < .15, `${pointerType} timed fallback is stable across sample rates: ${sparse}/${dense}`);
  }
  const defaultTouch = widthAt(inkOutline(line()), 65);
  for (const pressure of [0, .5, 1]) {
    const width = widthAt(inkOutline(line({ pressure })), 65);
    check(Math.abs(width - defaultTouch) < .05,
      `Constant touch pressure ${pressure} does not imply a heavy brush: ${width}`);
  }
  for (const pointerType of ['touch', 'pen']) {
    for (const pressure of [0, .12, .5, .9, 1]) {
      const width = widthAt(inkOutline(line({ pointerType, pressure, duration: 800 })), 65);
      check(width >= 1.25 && width <= 3.15,
        `${pointerType} pressure ${pressure} stays within a thin, readable width: ${width}`);
    }
  }
  const constantPen = [.12, 1].map(pressure => ({
    slow: widthAt(inkOutline(line({ pointerType: 'pen', pressure, duration: 800 })), 65),
    fast: widthAt(inkOutline(line({ pointerType: 'pen', pressure, duration: 100 })), 65)
  }));
  check(constantPen.every(({ slow, fast }) => Math.abs(slow - fast) < .05),
    'A pen keeps its measured pressure, including full-force values used as touch placeholders');

  const varying = line({ pointerType: 'pen', pressure: .12, duration: 800, samples: 100 });
  varying.forEach((point, index) => { if (index >= 30 && index < 65) point.pressure = .9; });
  const variedOutline = inkOutline(varying);
  check(widthAt(variedOutline, 50) > widthAt(variedOutline, 15) * 1.6, 'Pressing harder widens a stroke');
  check(widthAt(variedOutline, 85) < widthAt(variedOutline, 50) / 1.6, 'Pressing less narrows the same stroke promptly');

  const latePressure = line({ pressure: 1, duration: 800, samples: 100 });
  latePressure.forEach((point, index) => { if (index >= 65) point.pressure = .8; });
  const prefix = inkOutline(latePressure.slice(0, 51), false);
  const extended = inkOutline(latePressure, false);
  check(Math.abs(widthAt(prefix, 25) - widthAt(extended, 25)) < .05,
    'A later measured force sample does not change ink already drawn');

  const contact = line({ pressure: 1, duration: 1000, samples: 100, width: 8, height: 10 });
  contact.forEach((point, index) => {
    if (index >= 30 && index < 65) { point.width *= 2; point.height *= 2; }
  });
  const contactOutline = inkOutline(contact);
  const contactWidths = {
    light: widthAt(contactOutline, 15), firm: widthAt(contactOutline, 50), released: widthAt(contactOutline, 85)
  };
  check(contactWidths.firm > contactWidths.light * 1.2,
    `A larger touch contact widens ink when force is fixed: ${JSON.stringify(contactWidths)}`);
  check(Math.abs(contactWidths.light - contactWidths.released) < .1,
    'Reducing touch contact makes the line thin again');

  // Finger contact usually changes modestly; a doubled diameter alone does
  // not demonstrate a useful response on a phone.
  function contactChange(ratio, samples = 100) {
    return line({ pressure: 1, duration: 1000, samples, width: 8, height: 10 }).map((point, index) => {
      const progress = index / samples;
      const scale = progress >= .3 && progress < .65 ? ratio : 1;
      return { ...point, width: point.width * scale, height: point.height * scale };
    });
  }
  const modestContactWidths = {};
  for (const ratio of [.9, 1.1, 1.2]) {
    const outline = inkOutline(contactChange(ratio));
    const resting = widthAt(outline, 15), changed = widthAt(outline, 50), released = widthAt(outline, 85);
    modestContactWidths[ratio] = { resting, changed, released };
    check(ratio < 1 ? changed < resting * .9 : changed > resting * (ratio === 1.1 ? 1.1 : 1.2),
      `A ${Math.round((ratio - 1) * 100)}% contact change visibly changes finger ink: ${resting}/${changed}`);
    check(Math.abs(resting - released) < .05,
      `Returning to normal contact restores the thin body after a ${ratio} change`);
    const sparse = widthAt(inkOutline(contactChange(ratio, 25)), 50);
    const dense = widthAt(inkOutline(contactChange(ratio, 200)), 50);
    check(Math.abs(sparse - dense) / dense < .04,
      `Modest contact response is stable across sample rates: ${sparse}/${dense}`);
  }
  for (const ratio of [.2, 4]) {
    const outline = inkOutline(contactChange(ratio));
    const changed = widthAt(outline, 50);
    check(changed >= 1.45 && changed <= 2.91,
      `Extreme contact changes remain bounded, thin and readable: ${ratio}/${changed}`);
  }
  const smoothContact = contactChange(1.2);
  const beforeChange = widthAt(inkOutline(smoothContact.slice(0, 30), false), 28);
  const firstChange = widthAt(inkOutline(smoothContact.slice(0, 31), false), 30);
  const settledChange = widthAt(inkOutline(smoothContact, false), 50);
  check(firstChange > beforeChange && firstChange < settledChange - .05,
    `Finger contact transitions are filtered rather than jumping to full width: ${beforeChange}/${firstChange}/${settledChange}`);
  check(Math.abs(widthAt(inkOutline(smoothContact.slice(0, 30), false), 15)
    - widthAt(inkOutline(smoothContact, false), 15)) < .05,
  'Later finger contact changes preserve the width of existing ink');

  const scaledContact = contact.map(point => ({ ...point, width: point.width * 4, height: point.height * 4 }));
  const rotatedContact = contact.map(point => ({ ...point, width: point.height, height: point.width }));
  check(Math.abs(widthAt(inkOutline(scaledContact), 50) - contactWidths.firm) < .05,
    'Contact response uses a fresh relative baseline for each stroke');
  check(Math.abs(widthAt(inkOutline(rotatedContact), 50) - contactWidths.firm) < .05,
    'Rotating an elliptical contact does not change its pressure estimate');
  const settlingContact = line({ pressure: 1, duration: 800, samples: 100, width: 20, height: 20 });
  settlingContact.forEach((point, index) => {
    if (index < 3) point.width = point.height = [2, 10, 16][index];
  });
  const settledWidth = widthAt(inkOutline(settlingContact), 65);
  const restingWidth = widthAt(inkOutline(line({ pressure: 1, width: 20, height: 20 })), 65);
  check(Math.abs(settledWidth - restingWidth) < .1,
    `A tiny initial contact settling over the first 24ms does not make the entire stroke bold: ${settledWidth}/${restingWidth}`);
  const noGeometry = line({ pressure: 1 }).map(({ width, height, ...point }) => point);
  check(Math.abs(widthAt(inkOutline(noGeometry), 65) - defaultTouch) < .05,
    'Missing contact geometry falls back to the same thin ink as default 1-by-1 geometry');
  const measuredContact = contact.map(point => ({ ...point, pressure: .2 }));
  check(Math.abs(widthAt(inkOutline(measuredContact), 50) - widthAt(inkOutline(measuredContact), 15)) < .05,
    'Measured force takes precedence over contact geometry');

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
    check(box.width <= 3.15 && box.height <= 3.15,
      `A one-point gesture stays as thin as normal ink at force ${pressure}: ${JSON.stringify(box)}`);
    const centerX = (Math.min(...dot.map(point => point[0])) + Math.max(...dot.map(point => point[0]))) / 2;
    const centerY = (Math.min(...dot.map(point => point[1])) + Math.max(...dot.map(point => point[1]))) / 2;
    check(Math.abs(centerX - 30) < .05 && Math.abs(centerY - 40) < .05,
      `A one-point gesture remains centered at the actual touch point: ${centerX}/${centerY}`);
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
  function pointer(type, x, pressure, time, { coalesced, pointerType = 'pen', width = 1, height = 1 } = {}) {
    const position = new DOMPoint(x, 25).matrixTransform(matrix);
    const event = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 431, isPrimary: true,
      pointerType, button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: position.x, clientY: position.y, pressure, width, height
    });
    Object.defineProperty(event, 'timeStamp', { value: time });
    if (coalesced) Object.defineProperty(event, 'getCoalescedEvents', { value: () => coalesced });
    return event;
  }
  try {
    board.dispatchEvent(pointer('pointerdown', 10, .2, 100));
    check(input.active && started?.length === 1 && started[0].pointerType === 'pen' && Math.abs(started[0].pressure - .2) < .001,
      'Touchdown immediately includes measured force and pointer type');
    board.dispatchEvent(pointer('pointermove', 45, .1, 135, { coalesced: [
      pointer('pointermove', 20, .4, 110, { width: 8, height: 10 }),
      pointer('pointermove', 30, .6, 120, { width: 12, height: 15 }),
      pointer('pointermove', 40, .8, 130, { width: 16, height: 20 })
    ] }));
    board.dispatchEvent(pointer('pointerup', 50, 0, 140));
    check(!input.active && captured?.length === 5,
      'A complete coalesced batch replaces the aggregate dispatch event without double counting');
    check(captured.every((point, index) => Math.abs(point.x - (10 + index * 10)) < .001 && Math.abs(point.y - 25) < .001),
      'Coalesced samples retain their coordinates');
    check(captured.every((point, index) => Math.abs(point.pressure - [.2, .4, .6, .8, .8][index]) < .001),
      'Coalesced force is preserved and zero-force release keeps the previous pressure');
    check(captured.every((point, index) => point.time === 100 + index * 10 && point.pointerType === 'pen'),
      'Coalesced samples preserve timing and tool type');
    check(captured.every((point, index) => point.width === [1, 8, 12, 16, 16][index]
      && point.height === [1, 10, 15, 20, 20][index]),
    'Coalesced contact geometry is preserved and release defaults retain the last active contact');
    check(finite(inkOutline(captured)), 'Captured pointer metadata renders a valid brush stroke');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    check(paints === 0, 'Release cancels pending live paint');

    const touch = { pointerType: 'touch', width: 8, height: 10 };
    board.dispatchEvent(pointer('pointerdown', 10, .2, 200, touch));
    board.dispatchEvent(pointer('pointermove', 10, .2, 220, { ...touch, width: 12, height: 15 }));
    board.dispatchEvent(pointer('pointermove', 10, .8, 240, { ...touch, width: 12, height: 15 }));
    check(started.length === 3 && started.every(point => Math.abs(point.x - 10) < .001),
      'Stationary contact and pressure changes remain distinct timed samples');
    check(started.every((point, index) => point.time === [200, 220, 240][index])
      && Math.abs(started[0].pressure - .2) < .001 && Math.abs(started[2].pressure - .8) < .001,
    'Pressing at rest preserves the original sample and records the new pressure time');
    const tipBefore = bounds(inkOutline(started.slice(0, 1), false)).width;
    const tipAfter = bounds(inkOutline(started, false)).width;
    check(tipAfter > tipBefore * 1.2,
      `A stationary pressure change visibly updates the brush tip: ${tipBefore}/${tipAfter}`);
    board.dispatchEvent(pointer('pointerup', 30, 0, 260, { pointerType: 'touch', width: 0, height: 0 }));
    check(captured.at(-1).width === 12 && captured.at(-1).height === 15
      && Math.abs(captured.at(-1).pressure - .8) < .001,
    'Zero pressure and zero contact on release preserve the active touch values');
    check(finite(inkOutline(captured)), 'Stationary pressure changes render a finite outline');

    board.dispatchEvent(pointer('pointerdown', 10, 1, 300, { ...touch, width: 30, height: 40 }));
    check(started.length === 1 && started[0].time === 300 && started[0].width === 30,
      'A new touch begins with fresh samples and contact geometry');
    board.dispatchEvent(pointer('pointerup', 20, 0, 310, { pointerType: 'touch' }));
  } finally {
    input.cancel(false);
    board.remove();
  }
  return { checks, pressureWidths, contactWidths, modestContactWidths, pressure: 'passed', contact: 'passed', velocity: 'passed', metadata: 'passed' };
})()
