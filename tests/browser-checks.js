// Executed inside the real page by browser.py. Exercises public UI and pure geometry.
(() => {
  const { ALL, getTemplate } = KanaDraw.kana;
  const $ = id => document.getElementById(id);
  const board = $('board');
  let checks = 0;
  function check(condition, name) {
    if (!condition) throw new Error(name);
    checks++;
  }
  function item() { return ALL.find(candidate => candidate.id === board.dataset.kana); }
  function hintVisible() { return $('hint').getAttribute('aria-pressed') === 'true'; }
  function hintsHidden() { return !hintVisible() && !$('guides').children.length && $('handwritingReferences').hidden; }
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
  function boundsIn(nodes, parent) {
    const inverse = parent.getScreenCTM().inverse();
    const corners = nodes.flatMap(node => {
      const bounds = node.getBBox();
      const transform = inverse.multiply(node.getScreenCTM());
      return [[bounds.x, bounds.y], [bounds.x + bounds.width, bounds.y],
        [bounds.x, bounds.y + bounds.height], [bounds.x + bounds.width, bounds.y + bounds.height]]
        .map(([x, y]) => new DOMPoint(x, y).matrixTransform(transform));
    });
    const x = Math.min(...corners.map(point => point.x));
    const y = Math.min(...corners.map(point => point.y));
    return { x, y, width: Math.max(...corners.map(point => point.x)) - x,
      height: Math.max(...corners.map(point => point.y)) - y };
  }
  function centeredAt(bounds, x, y) {
    return Math.abs(bounds.x + bounds.width / 2 - x) < .02 &&
      Math.abs(bounds.y + bounds.height / 2 - y) < .02;
  }
  const regularSizes = new Map();
  function regularSize(source, smallChar) {
    const char = String.fromCodePoint(smallChar.codePointAt(0) + 1);
    const key = `${source}-${char}`;
    if (!regularSizes.has(key)) {
      const svg = KanaDraw.kana.el('svg', { width: 0, height: 0,
        style: 'position:absolute;visibility:hidden;pointer-events:none' }, document.body);
      const group = KanaDraw.kana.el('g', {}, svg);
      for (const d of KanaDraw[source][char]) KanaDraw.kana.el('path', { d }, group);
      const bounds = group.getBBox();
      const scale = source === 'animcjk' ? 109 / 1024 : 1;
      regularSizes.set(key, { width: bounds.width * scale, height: bounds.height * scale });
      svg.remove();
    }
    return regularSizes.get(key);
  }
  function checkCombination(first, small, source, candidate) {
    const name = `${source} ${candidate.id}`;
    check(centeredAt(first, 54.5, 54.5), `Normal kana centered in its own first cell: ${name}`);
    check(centeredAt(small, 136.25, 81.75), `Small kana sits in the lower-left of its own second cell: ${name}`);
    const regular = regularSize(source, [...candidate.char][1]);
    check(small.width / regular.width >= .47 && small.width / regular.width <= .56 &&
      small.height / regular.height >= .47 && small.height / regular.height <= .56,
    `Small kana is approximately half the corresponding full-size kana: ${name}`);
    check(first.x + first.width < small.x, `Combination glyphs do not overlap: ${name}`);
  }
  const reviewed = () => $('check').textContent === 'Next' && !$('check').disabled && $('next').hidden;
  const feedbackText = () => $('feedback').querySelector('strong')?.textContent || $('feedback').textContent;
  const prominentWarning = () => {
    const feedback = $('feedback'), emphasis = feedback.querySelector('strong');
    const icon = feedback.querySelector('.feedback-icon');
    return feedback.classList.contains('warning') && emphasis &&
      Number(getComputedStyle(emphasis).fontWeight) >= 600 &&
      icon?.textContent === '!' && icon.getAttribute('aria-hidden') === 'true';
  };
  const noWarning = () => !$('feedback').classList.contains('warning') && !$('feedback').querySelector('.feedback-icon');
  const noApproval = () => !/\bOK\b/.test($('feedback').textContent);
  check($('appVersion').textContent === `Version ${document.documentElement.dataset.version}`, 'The running app reports the expected release after initialization');
  check(hintsHidden(), 'The first kana starts with its guide and examples hidden');
  check(ALL.length === 230, 'Full inventory contains 230 practice items');
  check(new Set(ALL.map(candidate => candidate.id)).size === 230, 'No duplicate kana IDs');
  const glyphs = new Set(ALL.flatMap(candidate => [...candidate.char]));
  check(glyphs.size === 164, '164 distinct glyphs support the complete inventory');
  for (const source of ['kanjivg', 'animcjk', 'klee']) {
    for (const char of glyphs) check(KanaDraw[source][char]?.length > 0, `${source} has ${char}`);
  }
  for (const script of ['h', 'k', 'both']) {
    choose(script);
    check($('question').textContent.endsWith(`of ${script === 'both' ? 92 : 46}`), `${script} defaults to one prompt per base family`);
    check(document.querySelectorAll('#scriptChoices [aria-pressed="true"]').length === 1, `${script} selected state`);
    check(script === 'both' || item().script === script, `${script} prompt matches selection`);
  }
  check([...document.querySelectorAll('[name="forms"]:checked')].map(input => input.value).join() === 'voiced,yoon', 'Voiced and combinations default on; small kana default off');
  check(document.querySelector('[data-order="mixed"]').getAttribute('aria-pressed') === 'true', 'One per kana is the default order');
  $('basicsOnly').click();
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
  check(defaults.script === 'h' && !defaults.forms.length && defaults.order === 'mixed', 'Unknown forms are removed and invalid order uses the default');
  const fresh = normalizePreferences();
  check(fresh.forms.join() === 'voiced,yoon' && fresh.order === 'mixed', 'Missing preferences enable voiced, combinations and one per kana');
  check(!Object.hasOwn(normalizePreferences({ hint: true }), 'hint'), 'Old saved hint visibility is ignored');
  const basic = normalizePreferences({ forms: [], order: 'basics-first' });
  check(!basic.forms.length && basic.order === 'basics-first', 'Explicit saved basics-only choices override the defaults');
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
  check(!board.contains($('handwritingReferences')), 'Alternative examples are outside the drawing surface');
  const visited = new Set();
  for (let i = 0; i < ALL.length; i++) {
    const candidate = item();
    check(hintsHidden(), `Every new kana starts with its guide and examples hidden: ${candidate.id}`);
    $('hint').click();
    check(hintVisible() && !$('handwritingReferences').hidden, `Hint reveals the current guide and reference cards: ${candidate.id}`);
    if (i === 0) check($('handwritingReferences').getBoundingClientRect().top >= document.querySelector('.practice').getBoundingClientRect().bottom, 'References sit below the practice controls');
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
    const outlines = $('guides').querySelector('.guide-outlines');
    const guideBounds = outlines.getBBox();
    const combined = [...candidate.char].length === 2;
    if (combined) {
      check(template.w === 218 && board.viewBox.baseVal.width === 218, `Combination uses two complete practice cells: ${candidate.id}`);
      const paths = [...outlines.querySelectorAll('path')];
      const split = KanaDraw.kanjivg[[...candidate.char][0]].length;
      checkCombination(boundsIn(paths.slice(0, split), outlines), boundsIn(paths.slice(split), outlines), 'kanjivg', candidate);
      check(!$('promptDetail').textContent.includes('small'), `Combination prompt omits small-kana instruction: ${candidate.id}`);
    } else {
      check(centeredAt(guideBounds, 54.5, 54.5), `Centered overlay: ${candidate.id}`);
    }
    check(guideBounds.x >= -.1 && guideBounds.y >= -.1 && guideBounds.x + guideBounds.width <= template.w + .1 && guideBounds.y + guideBounds.height <= 109.1, `No clipped overlay strokes: ${candidate.id}`);
    check($('check').disabled && !$('next').disabled, `Skip available before drawing: ${candidate.id}`);
    for (const [source, id] of [['animcjk', 'animcjkReference'], ['klee', 'kleeReference']]) {
      const count = [...candidate.char].reduce((sum, char) => sum + KanaDraw[source][char].length, 0);
      check($(id).querySelectorAll('path').length === count, `Complete ${source} example: ${candidate.id}`);
      check($(id).getAttribute('aria-label').includes(candidate.char), `Current ${source} reference label`);
      const bounds = $(id).getBBox();
      const viewBox = $(id).viewBox.baseVal;
      if (combined) {
        check(viewBox.width === 218, `Two-cell ${source} reference: ${candidate.id}`);
        const groups = [...$(id).firstElementChild.children];
        check(groups.length === 2, `Each ${source} reference glyph has its own layout: ${candidate.id}`);
        checkCombination(boundsIn([groups[0]], $(id)), boundsIn([groups[1]], $(id)), source, candidate);
      } else {
        check(centeredAt(bounds, 54.5, 54.5), `Centered ${source} reference: ${candidate.id}`);
      }
      check(bounds.x >= -.1 && bounds.y >= -.1 && bounds.x + bounds.width <= viewBox.width + .1 && bounds.y + bounds.height <= viewBox.height + .1, `No clipped ${source} strokes: ${candidate.id}`);
    }
    for (const reference of template.strokes) draw(reference.points);
    check(!reviewed() && !$('check').disabled && !$('next').disabled, `Drawing never auto-completes: ${candidate.id}`);
    $('check').click();
    check(reviewed() && !$('check').disabled && $('next').hidden, `Check becomes Next: ${candidate.id}`);
    check($('feedback').textContent === 'Count and directions look OK. Compare the shape.', `Canonical feedback describes the checked count and directions: ${candidate.id}`);
    check(noWarning(), `Canonical drawing has no warning emphasis: ${candidate.id}`);
    check(!$('hint').disabled, `Hint available after completing ${candidate.id}`);
    $('check').click();
    check(hintsHidden(), 'Next hides both manually opened hints and the review guide');
  }
  check($('question').textContent === 'Kana 1 of 230', 'End of deck starts a new round');
  check(!$('completed'), 'No completion score is recorded or displayed');
  choose('k');
  for (let i = 0; board.dataset.kana !== 'k-ニ' && i < 115; i++) $('next').click();
  check(board.dataset.kana === 'k-ニ', 'Select two parallel strokes to isolate positional order');
  for (const reference of [...getTemplate(item()).strokes].reverse()) draw(reference.points);
  $('check').click();
  check(reviewed() && prominentWarning() && feedbackText() === 'Start stroke 2 below stroke 1.', 'Reversed stroke positions get a prominent warning even with matching count and directions');
  $('check').click();
  check(board.dataset.kana !== 'k-ニ' && hintsHidden() && !$('userInk').children.length && noWarning(), 'Next remains available after a positional warning and resets the drawing');
  choose('h');
  for (let i = 0; board.dataset.kana !== 'h-あ' && i < 115; i++) $('next').click();
  const template = getTemplate(item());
  pointEvent('pointerdown', template.strokes[0].start);
  pointEvent('pointercancel', template.strokes[0].start);
  check($('userInk').children.length === 0, 'Pointer cancellation removes unfinished stroke');
  if (hintVisible()) $('hint').click();
  draw(template.strokes[0].points);
  check(!$('check').disabled, 'Check available after the first stroke');
  const ink = $('userInk').innerHTML;
  $('check').click();
  check(reviewed() && $('userInk').innerHTML === ink, 'Early review retains the drawing and enables Next');
  check(noApproval(), 'An unfinished drawing does not get approval');
  check(feedbackText() === 'Expected 3 strokes; you drew 1.' && prominentWarning(), 'Missing strokes get bold count feedback with an accessible decorative exclamation mark');
  check(hintVisible() && !$('handwritingReferences').hidden, 'Check always reveals the full guide and examples');
  check(!Object.hasOwn(JSON.parse(localStorage.getItem('kanaDrawOffline.v2')), 'hint'), 'Automatic reveal does not store hint visibility');
  $('hint').click();
  check($('handwritingReferences').hidden && !$('guides').children.length, 'Hint can still be hidden after review');
  check($('userInk').innerHTML === ink && reviewed(), 'Hint toggle preserves the drawing and Next');
  check(prominentWarning() && feedbackText() === 'Expected 3 strokes; you drew 1.', 'Hiding the hint preserves the count warning');
  $('hint').click();
  check(prominentWarning() && reviewed() && hintVisible(), 'Showing the hint preserves the warning and enabled Next');
  $('undo').click();
  check(!$('userInk').children.length && $('check').disabled && !$('next').hidden, 'Undo restores Check and Skip');
  check(noWarning(), 'Undo clears stale warning emphasis');
  const start = template.strokes[0].start;
  draw([start, {x:start.x - 20, y:start.y}]);
  for (const reference of template.strokes.slice(1)) draw(reference.points);
  const beforeReview = $('userInk').innerHTML;
  $('check').click();
  check(reviewed() && $('feedback').textContent.includes('Stroke 1 usually starts'), 'Direction hint is advisory and still enables Next');
  check(noApproval(), 'An obviously wrong direction does not get approval');
  check(prominentWarning(), 'An obviously wrong starting direction gets prominent feedback');
  check($('userInk').innerHTML === beforeReview && !$('check').disabled, 'Directional feedback leaves all ink editable');
  draw([{x:5,y:5},{x:100,y:100}]);
  check(!reviewed() && $('check').textContent === 'Check' && $('userInk').querySelectorAll('path').length === 4, 'Drawing after review restores Check');
  check(noWarning(), 'Drawing after review clears the previous warning');
  $('undo').click();
  $('check').click();
  check(reviewed() && prominentWarning(), 'Review after an edit restores the directional warning and enables Next');
  $('clear').click();
  check(!$('userInk').children.length && $('undo').disabled && $('clear').disabled && $('check').disabled, 'Clear resets drawing and controls');
  check(noWarning() && !$('next').disabled && !$('next').hidden, 'Clear removes the warning and keeps Skip available');
  const firstPoints = template.strokes[0].points;
  const pivotIndex = Math.floor(firstPoints.length * .7), pivot = firstPoints[pivotIndex];
  draw(firstPoints.map((point, index) => index <= pivotIndex ? point : { x: 2 * pivot.x - point.x, y: 2 * pivot.y - point.y }));
  for (const reference of template.strokes.slice(1)) draw(reference.points);
  const wrongEndInk = $('userInk').innerHTML;
  $('check').click();
  check(reviewed() && noApproval() && feedbackText().startsWith('Stroke 1 usually ends ') && prominentWarning(), 'A correct start with an opposite ending receives prominent specific feedback and allows Next');
  check(hintVisible() && !$('handwritingReferences').hidden && $('userInk').innerHTML === wrongEndInk, 'Wrong-ending feedback reveals the guide and preserves ink');
  $('clear').click();
  draw([{ x: 10, y: 10 }, { x: 10.1, y: 10.1 }]);
  $('check').click();
  check(reviewed() && $('strokeCount').textContent === '1 stroke drawn', 'Even a tiny mark can be reviewed and moved past');
  check(noApproval(), 'A tiny mark does not get approval');
  $('clear').click();
  for (let i = 0; i < template.strokes.length; i++) draw([{ x: 10 + i * 10, y: 10 }, { x: 10.1 + i * 10, y: 10.1 }]);
  $('check').click();
  check(reviewed() && noApproval(), 'Matching the stroke count with tiny marks does not get approval');
  check(noWarning(), 'Unclear strokes use ordinary feedback without warning emphasis');
  check(hintVisible() && !$('handwritingReferences').hidden, 'Unclear drawings still reveal the guide and examples');
  $('clear').click();
  for (const reference of template.strokes) draw(reference.points);
  draw([{ x: 5, y: 5 }, { x: 100, y: 100 }]);
  $('check').click();
  check(reviewed() && noApproval() && feedbackText() === 'Expected 3 strokes; you drew 4.' && prominentWarning(), 'Extra strokes get prominent count feedback and allow Next');
  const previous = board.dataset.kana;
  $('check').click();
  check(board.dataset.kana !== previous && $('check').disabled && $('check').textContent === 'Check', 'Next advances and resets the primary action');
  check(noWarning() && !$('next').disabled && !$('next').hidden, 'Next clears the warning and leaves Skip available on the new kana');
  check(hintsHidden(), 'Automatic review guide does not reveal the next answer');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
  check(hintVisible(), 'Keyboard hint shortcut');
  $('next').click();
  check(hintsHidden(), 'Skip hides a manually opened hint');
  $('hint').click();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
  check(hintsHidden(), 'Keyboard Next hides a manually opened hint');
  $('hint').click();
  choose('k');
  check(hintsHidden(), 'Script switching starts with hints hidden');
  check($('promptLabel').textContent.includes('katakana'), 'Prompt distinguishes script');
  for (const [action, name] of [
    [() => document.querySelector('[name="forms"][value="small"]').click(), 'Changing optional forms'],
    [() => document.querySelector('[data-order="mixed"]').click(), 'Changing practice order'],
    [() => $('basicsOnly').click(), 'Starting a basics-only round']
  ]) {
    $('hint').click();
    action();
    check(hintsHidden(), `${name} hides the previous hint`);
  }
  const saved = JSON.parse(localStorage.getItem('kanaDrawOffline.v2'));
  check(Object.keys(saved).sort().join() === 'forms,order,script', 'Only script, forms and order are stored');
  chooseForms(['voiced', 'yoon', 'small']);
  choose('h');
  return { checks, glyphs: glyphs.size, templates: ALL.length, reviewedCharacters: visited.size };
})()
