// Gesture lifecycle and frame pacing, including browsers without coalesced input.
(async () => {
  const $ = id => document.getElementById(id);
  const board = $('board');
  const tick = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const check = (condition, name) => { if (!condition) throw new Error(name); };
  $('basicsOnly').click();
  document.querySelector('[data-script="h"]').click();
  for (let i = 0; board.dataset.kana !== 'h-く' && i < 46; i++) $('next').click();
  await tick();
  const reference = KanaDraw.kana.getTemplate(KanaDraw.kana.ALL.find(item => item.id === 'h-く')).strokes[0];
  const screenMatrix = board.getScreenCTM();
  function event(type, point, id = 1, primary = true, coalesced) {
    const screen = new DOMPoint(point.x, point.y).matrixTransform(screenMatrix);
    const value = new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, isPrimary: primary, pointerType: 'touch', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: screen.x, clientY: screen.y });
    Object.defineProperty(value, 'getCoalescedEvents', { value: coalesced === undefined ? undefined : () => coalesced });
    return value;
  }
  const send = (type, point, id, primary, coalesced) => board.dispatchEvent(event(type, point, id, primary, coalesced));

  const corner = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }];
  const unchanged = JSON.stringify(corner);
  const cornerPath = KanaDraw.drawing.smoothPath(corner);
  check(cornerPath.includes('L20.00 0.00') && cornerPath.endsWith('L20.00 20.00'), 'Smoothing preserves corners and exact endpoints');
  check(JSON.stringify(corner) === unchanged, 'Display smoothing never modifies recognition samples');

  const originalMatrix = board.getScreenCTM;
  let matrixReads = 0;
  board.getScreenCTM = function () { matrixReads++; return originalMatrix.call(this); };
  let liveUpdates = 0;
  const observer = new MutationObserver(records => {
    liveUpdates += records.filter(record => record.target.id === 'live' && record.attributeName === 'd').length;
  });
  observer.observe($('userInk'), { subtree: true, attributes: true, attributeFilter: ['d'] });
  send('pointerdown', reference.points[0]);
  check(!!$('liveDot'), 'First touch is visible immediately');
  for (const point of reference.points.slice(1, -1)) send('pointermove', point);
  await tick();
  check(liveUpdates === 1, `Burst of moves paints once per frame (observed ${liveUpdates})`);
  check(matrixReads === 1, 'Touch sampling does not reread page geometry on every move');
  check($('live').getAttribute('d').includes('Q'), 'Live ink uses smooth curves');
  send('pointerup', reference.points.at(-1));
  check(!$('check').disabled, 'A complete touch gesture enables Check');
  $('check').click();
  check($('feedback').textContent.startsWith('Nice work.'), 'Fallback without coalesced events completes the drawing');
  const finishedPath = $('userInk').querySelector('path').getAttribute('d');
  const endpoint = reference.points.at(-1);
  check(finishedPath.endsWith(`L${endpoint.x.toFixed(2)} ${endpoint.y.toFixed(2)}`), 'Fast release retains final point');
  observer.disconnect();
  board.getScreenCTM = originalMatrix;
  $('clear').click();

  // A single dispatched move can contain an entire high-frequency sample batch.
  send('pointerdown', reference.points[0]);
  const samples = reference.points.slice(1, -1).map(point => event('pointermove', point));
  send('pointermove', reference.points.at(-2), 1, true, samples);
  send('pointerup', reference.points.at(-1));
  check(!$('check').disabled, 'A complete touch gesture enables Check');
  $('check').click();
  check($('feedback').textContent.startsWith('Nice work.'), 'Coalesced samples are retained for recognition');
  $('clear').click();

  send('pointerdown', reference.points[0]);
  send('pointermove', reference.points[1]);
  const currentPath = $('live').getAttribute('d');
  send('pointerdown', { x: 95, y: 10 }, 2, false);
  send('pointermove', { x: 95, y: 95 }, 2, false);
  send('pointerup', { x: 95, y: 95 }, 2, false);
  check($('live').getAttribute('d') === currentPath, 'Second finger does not take over the gesture');
  send('pointercancel', reference.points[1]);
  await tick();
  check(!$('userInk').children.length && $('strokeCount').textContent === '0 strokes drawn', 'Cancellation discards pending frame without submitting a stroke');

  for (const interruption of ['clear', 'next', 'blur', 'resize', 'lostpointercapture']) {
    send('pointerdown', reference.points[0]);
    send('pointermove', reference.points[1]);
    if (interruption === 'clear' || interruption === 'next') $(interruption).click();
    else if (interruption === 'lostpointercapture') send('lostpointercapture', reference.points[1]);
    else window.dispatchEvent(new Event(interruption));
    await tick();
    check(!$('userInk').children.length, `${interruption} cancels pending ink without resurrecting it`);
    send('pointerup', reference.points.at(-1));
    check(!$('userInk').children.length, `${interruption} ignores late pointerup`);
    for (let i = 0; board.dataset.kana !== 'h-く' && i < 46; i++) $('next').click();
  }
  // Restore all sources/forms for the screenshot and full-inventory checks.
  document.querySelectorAll('[name="forms"]').forEach(checkbox => { if (!checkbox.checked) checkbox.click(); });
  return { framePacing: 'passed', rawInput: 'passed', secondaryTouch: 'passed', cancellation: 'passed' };
})()
