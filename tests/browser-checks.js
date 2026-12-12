// Executed inside the real page by browser.py. Exercises public UI and pure geometry.
(() => {
  const { ALL, getTemplate } = KanaDraw.kana;
  const { checkDrawing } = KanaDraw.matcher;
  const $ = id => document.getElementById(id);
  const board = $('board');
  let checks = 0;
  function check(condition, name) {
    if (!condition) throw new Error(name);
    checks++;
  }
  function item() { return ALL.find(candidate => candidate.id === board.dataset.kana); }
  function hintVisible() { return $('hint').getAttribute('aria-pressed') === 'true'; }
  function choose(script) { document.querySelector(`[data-script="${script}"]`).click(); }
  function chooseForms(types) {
    document.querySelectorAll('[name="forms"]').forEach(checkbox => {
      if (checkbox.checked !== types.includes(checkbox.value)) checkbox.click();
    });
  }
  function pointEvent(type, point) {
    const screen = new DOMPoint(point.x, point.y).matrixTransform(board.getScreenCTM());
    board.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'pen',
      button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: screen.x, clientY: screen.y
    }));
  }
  function draw(points) {
    pointEvent('pointerdown', points[0]);
    points.slice(1, -1).forEach(point => pointEvent('pointermove', point));
    pointEvent('pointerup', points[points.length - 1]);
  }
  const complete = () => $('feedback').textContent.startsWith('Nice work.');
  check(ALL.length === 230, 'Full inventory contains 230 practice items');
  check(new Set(ALL.map(candidate => candidate.id)).size === 230, 'No duplicate kana IDs');
  const glyphs = new Set(ALL.flatMap(candidate => [...candidate.char]));
  check(glyphs.size === 164, '164 distinct glyphs support the complete inventory');
  for (const source of ['kanjivg', 'animcjk', 'klee']) {
    for (const char of glyphs) check(KanaDraw[source][char]?.length > 0, `${source} has ${char}`);
  }
  for (const script of ['h', 'k', 'both']) {
    choose(script);
    check($('question').textContent.endsWith(`of ${script === 'both' ? 92 : 46}`), `${script} defaults to basic kana`);
    check(document.querySelectorAll('#scriptChoices [aria-pressed="true"]').length === 1, `${script} selected state`);
    check(script === 'both' || item().script === script, `${script} prompt matches selection`);
  }
  check(!document.querySelector('[name="forms"]:checked'), 'Advanced forms are opt-in');
  choose('h');
  chooseForms(['voiced']);
  check($('question').textContent.endsWith('of 72'), 'Voiced option adds 26 forms');
  chooseForms(['yoon']);
  check($('question').textContent.endsWith('of 67'), 'Combinations alone excludes voiced combinations');
  chooseForms(['voiced', 'yoon']);
  check($('question').textContent.endsWith('of 105'), 'Voiced combinations appear when both options are enabled');
  $('basicsOnly').click();
  check($('question').textContent.endsWith('of 46') && !document.querySelector('[name="forms"]:checked'), 'Basics only resets optional forms');

  const { normalizePreferences, selectPool, buildDeck, familyOf } = KanaDraw.practice;
  const defaults = normalizePreferences({ script: 'invalid', forms: ['unknown'], order: 'invalid' });
  check(defaults.script === 'h' && !defaults.forms.length && defaults.order === 'basics-first', 'Invalid preferences use basic defaults');
  let seed = 42;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  for (let mask = 0; mask < 8; mask++) {
    const forms = ['voiced', 'yoon', 'small'].filter((_, bit) => mask & (1 << bit));
    const prefs = { script: 'both', forms, order: 'basics-first' };
    const pool = selectPool(prefs), ordered = buildDeck(prefs, random);
    check(ordered.slice(0, 92).every(kana => kana.type === 'basic'), `Basics precede optional forms, selection ${mask}`);
    check(ordered.length === pool.length && new Set(ordered.map(kana => kana.id)).size === pool.length, `Ordered round covers selected set once, selection ${mask}`);
    const allowed = new Set(pool.map(kana => kana.id));
    for (let round = 0; round < 10; round++) {
      const mixed = buildDeck({ ...prefs, order: 'mixed' }, random);
      check(mixed.length === 92 && new Set(mixed.map(familyOf)).size === 92, 'Random mix visits each base family once');
      check(mixed.every(kana => allowed.has(kana.id)), 'Random mix includes only enabled forms');
    }
  }
  let basicCount = 0, promptCount = 0;
  for (let round = 0; round < 100; round++) {
    const mixed = buildDeck({ script: 'both', forms: ['voiced', 'yoon', 'small'], order: 'mixed' }, random);
    basicCount += mixed.filter(kana => kana.type === 'basic').length;
    promptCount += mixed.length;
  }
  check(basicCount / promptCount > .7 && basicCount / promptCount < .95, 'Random mixing favors basics and still shows variants');
  chooseForms(['voiced', 'yoon', 'small']);
  document.querySelector('[data-order="mixed"]').click();
  check($('question').textContent.endsWith('of 46'), 'Mixed round uses base families');
  document.querySelector('[data-order="basics-first"]').click();
  choose('both');
  check($('question').textContent.endsWith('of 230'), 'All options retain access to all 230 items');
  let drawingComparisons = 0;
  for (const candidate of ALL) {
    const template = getTemplate(candidate);
    const strokes = template.strokes.map(stroke => stroke.points);
    check(checkDrawing(strokes, template).ok, `Exact drawing: ${candidate.id}`);
    check(!checkDrawing(strokes.map(points => [...points].reverse()), template).ok, `Wrong stroke starts rejected: ${candidate.id}`);
    for (let i = 0; i < strokes.length - 1; i++) {
      const swapped = [...strokes];
      [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
      check(!checkDrawing(swapped, template).ok, `Swapped strokes ${i + 1}/${i + 2} rejected: ${candidate.id}`);
    }
    const roughStarts = strokes.map((points, index) => points.map((point, i) => {
      const fade = Math.max(0, 1 - i / Math.max(4, points.length * .2));
      const offset = template.strokes[index].len < 24 ? 2 : 5;
      return { x: point.x + offset * fade, y: point.y - offset * .5 * fade };
    }));
    check(checkDrawing(roughStarts, template).ok, `Rough starts remain accepted: ${candidate.id}`);
    const split = strokes.flatMap(points => {
      const middle = Math.floor(points.length / 2);
      return [points.slice(0, middle + 1), points.slice(middle)];
    });
    check(checkDrawing(split, template).ok, `Split strokes: ${candidate.id}`);
    check(checkDrawing([strokes[0], ...strokes], template).ok, `Retracing the current stroke is accepted: ${candidate.id}`);
    for (const scale of [.65, 1.35]) {
      const varied = strokes.map(points => points.map((p, i) => ({
        x: template.w / 2 + (p.x - template.w / 2) * scale + 7 + .7 * Math.sin(i),
        y: 54.5 + (p.y - 54.5) * scale + 5 + .7 * Math.cos(i)
      })));
      check(checkDrawing(varied, template).ok, `Size, offset and wobble: ${candidate.id}, scale ${scale}`);
      drawingComparisons++;
    }
    if (candidate.type === 'voiced') {
      check(!checkDrawing(strokes.slice(0, -1), template).ok, `Missing accent rejected: ${candidate.id}`);
    }
    if (candidate.type === 'yoon') {
      const firstCount = KanaDraw.kanjivg[candidate.char[0]].length;
      check(!checkDrawing(strokes.slice(0, firstCount), template).ok, `Missing second kana rejected: ${candidate.id}`);
    }
  }
  const horizontal = { strokes: [{ points: [{ x: 20, y: 55 }, { x: 90, y: 55 }], len: 70 }] };
  check(!checkDrawing([[{ x: 55, y: 55 }, { x: 55.5, y: 55.5 }]], horizontal).ok, 'Taps rejected');
  check(!checkDrawing([[{ x: 55, y: 20 }, { x: 55, y: 90 }]], horizontal).ok, 'Unrelated perpendicular line rejected');
  const loop = Array.from({ length: 65 }, (_, i) => ({ x: 55 + 25 * Math.cos(i * Math.PI / 32), y: 55 + 25 * Math.sin(i * Math.PI / 32) }));
  check(!checkDrawing([loop], horizontal).ok, 'Loop cannot substitute for a line');
  check(checkDrawing([[{x:20,y:55},{x:55,y:55},{x:90,y:55}]], horizontal).ok, 'Joined line parts accepted');
  check(!checkDrawing([[{x:55,y:55},{x:90,y:55},{x:20,y:55},{x:55,y:55}]], horizontal).ok, 'Complete line started in the middle is rejected');
  check(!checkDrawing([[{x:20,y:55},{x:22,y:55}],[{x:90,y:55},{x:22,y:55}]], horizontal).ok, 'Small initial mark cannot disguise a reversed stroke');
  check(checkDrawing([[{x:20,y:55},{x:55,y:55}],[{x:57,y:57},{x:90,y:55}]], horizontal).ok, 'Accidental lift with a slightly displaced continuation is accepted');
  check(checkDrawing([[{x:20,y:55},{x:20.1,y:55}],[{x:20,y:55},{x:90,y:55}]], horizontal).ok, 'Negligible tap does not shift stroke order');
  for (const [drawn, requested] of [['か','が'], ['は','ぱ'], ['シ','ツ'], ['ソ','ン'], ['ろ','る']]) {
    const from = getTemplate(ALL.find(kana => kana.char === drawn));
    const to = getTemplate(ALL.find(kana => kana.char === requested));
    check(!checkDrawing(from.strokes.map(stroke => stroke.points), to).ok, `Confusable ${drawn} cannot substitute for ${requested}`);
  }

  if (!hintVisible()) $('hint').click();
  check(!$('handwritingReferences').hidden, 'Hint reveals reference cards');
  check(!board.contains($('handwritingReferences')), 'Alternative examples are outside the drawing surface');
  check($('handwritingReferences').getBoundingClientRect().top >= document.querySelector('.practice').getBoundingClientRect().bottom, 'References sit below the practice controls');
  const visited = new Set();
  for (let i = 0; i < ALL.length; i++) {
    const candidate = item();
    check(!visited.has(candidate.id), `No repeat before deck exhausted: ${candidate.id}`);
    visited.add(candidate.id);
    if (i < 92) check(candidate.type === 'basic', 'Entire basic set comes before advanced prompts');
    const template = getTemplate(candidate);
    check($('guides').querySelectorAll('path').length === template.strokes.length, `Full overlay: ${candidate.id}`);
    check($('guides').querySelectorAll('.start-dot').length === template.strokes.length && $('guides').querySelectorAll('.stroke-number').length === template.strokes.length, `Every stroke has a numbered starting point: ${candidate.id}`);
    for (const marker of $('guides').querySelectorAll('text, circle')) {
      const bounds = marker.getBBox();
      check(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= template.w && bounds.y + bounds.height <= 109, `Unclipped start marker: ${candidate.id}`);
    }
    const guideBounds = $('guides').querySelector('.guide-outlines').getBBox();
    check(Math.abs(guideBounds.x + guideBounds.width / 2 - template.w / 2) < .02 && Math.abs(guideBounds.y + guideBounds.height / 2 - 54.5) < .02, `Centered overlay: ${candidate.id}`);
    check($('check').disabled && !$('next').disabled, `Skip available before drawing: ${candidate.id}`);
    for (const [source, id] of [['animcjk', 'animcjkReference'], ['klee', 'kleeReference']]) {
      const count = [...candidate.char].reduce((sum, char) => sum + KanaDraw[source][char].length, 0);
      check($(id).querySelectorAll('path').length === count, `Complete ${source} example: ${candidate.id}`);
      check($(id).getAttribute('aria-label').includes(candidate.char), `Current ${source} reference label`);
      const bounds = $(id).getBBox();
      const viewBox = $(id).viewBox.baseVal;
      check(Math.abs(bounds.x + bounds.width / 2 - viewBox.width / 2) < .02 && Math.abs(bounds.y + bounds.height / 2 - 54.5) < .02, `Centered ${source} reference: ${candidate.id}`);
      check(bounds.x >= -.1 && bounds.y >= -.1 && bounds.x + bounds.width <= viewBox.width + .1 && bounds.y + bounds.height <= viewBox.height + .1, `No clipped ${source} strokes: ${candidate.id}`);
    }
    for (const reference of template.strokes) draw(reference.points);
    check(!complete() && !$('check').disabled && !$('next').disabled, `Drawing never auto-completes: ${candidate.id}`);
    $('check').click();
    check(complete(), `Check correctly ordered strokes: ${candidate.id}`);
    check(!$('hint').disabled, `Hint available after completing ${candidate.id}`);
    $('next').click();
    check(hintVisible() && !$('handwritingReferences').hidden, 'Hint and examples persist after next');
  }
  check($('question').textContent === 'Kana 1 of 230', 'End of deck starts a new round');
  check($('completed').textContent === '0 completed', 'Round count resets');
  choose('h');
  for (let i = 0; board.dataset.kana !== 'h-あ' && i < 115; i++) $('next').click();
  const template = getTemplate(item());
  pointEvent('pointerdown', template.strokes[0].start);
  pointEvent('pointercancel', template.strokes[0].start);
  check($('userInk').children.length === 0, 'Pointer cancellation removes unfinished stroke');
  draw(template.strokes[0].points);
  check(!$('check').disabled, 'Check available after the first stroke');
  const ink = $('userInk').innerHTML;
  $('check').click();
  check(!complete() && $('userInk').innerHTML === ink, 'Early check retains incomplete drawing');
  $('hint').click();
  check($('handwritingReferences').hidden && !$('guides').children.length, 'Hide hint hides overlay and references together');
  check($('userInk').innerHTML === ink, 'Hint toggle preserves drawing');
  $('hint').click();
  $('undo').click();
  check($('userInk').children.length === 0, 'Undo removes last stroke');
  for (const reference of [template.strokes[1], template.strokes[0], template.strokes[2]]) draw(reference.points);
  const wrongOrderInk = $('userInk').innerHTML;
  $('check').click();
  check(!complete() && $('feedback').textContent.includes('stroke 1'), 'Check identifies the first stroke with incorrect order');
  check($('userInk').innerHTML === wrongOrderInk && !$('next').disabled && !$('check').disabled, 'Order feedback preserves drawing, Check and Skip');
  $('clear').click();
  for (const reference of template.strokes) draw(reference.points);
  check(!complete(), 'Normal stroke order also waits for Check');
  $('check').click();
  check(complete(), 'Check accepts complete kana');
  draw([{x:5,y:5},{x:100,y:100}]);
  check(!complete() && $('userInk').querySelectorAll('path').length === 4, 'Further drawing allowed after success and invalidates result');
  $('undo').click();
  $('check').click();
  check(complete(), 'Undo restores geometry for another check');
  $('hint').click();
  check(complete() && !$('hint').disabled, 'Hint remains usable after completion');
  $('undo').click();
  check(!complete() && $('strokeCount').textContent === '2 strokes drawn', 'Undo after completion reopens drawing');
  $('clear').click();
  check($('userInk').children.length === 0 && $('undo').disabled && $('clear').disabled, 'Clear resets drawing and controls');
  draw([{ x: 10, y: 10 }, { x: 10.1, y: 10.1 }]);
  $('check').click();
  check(!complete() && $('strokeCount').textContent === '1 stroke drawn', 'Tap is retained but does not complete the kana');
  $('undo').click();
  check($('userInk').children.length === 0, 'Undo removes rejected stroke');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
  check(hintVisible(), 'Keyboard hint shortcut');
  choose('k');
  check(hintVisible() && !$('handwritingReferences').hidden, 'Script switching preserves hint preference');
  check($('promptLabel').textContent.includes('katakana'), 'Prompt distinguishes script');
  choose('h');
  return { checks, glyphs: glyphs.size, templates: ALL.length, variedDrawingComparisons: drawingComparisons, drawnCharacters: visited.size };
})()
