// Practice state, input handling, and rendering.
(() => {
  'use strict';
  const VERSION = '1.0.12';
  const { getTemplate, el, svgPath, refPath, renderReference } = KanaDraw.kana;
  const { checkDrawing } = KanaDraw.matcher;
  const { normalizePreferences, buildDeck } = KanaDraw.practice;
  const { inkPath, createInput } = KanaDraw.drawing;
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'kanaDrawOffline.v2';
  let storageOK = true;
  function readPreferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved && typeof saved === 'object' ? saved : {};
    } catch (_) {
      storageOK = false;
      return {};
    }
  }
  const saved = readPreferences();
  const preferences = normalizePreferences(saved);
  let deck = [], index = 0, current, template;
  let strokes = [], drawing = null;
  let reviewed = false, hintShown = false, reviewMessage = '', reviewWarning = false;
  const hintVisible = () => hintShown;
  const board = $('board');
  const input = createInput(board, {
    canStart: () => !!template,
    onStart: points => {
      reviewed = false;
      drawing = points;
      message('Check when ready.');
      renderBoard();
      renderControls();
    },
    onPaint: points => {
      $('live')?.setAttribute('d', inkPath(points, false));
    },
    onEnd: points => {
      drawing = null;
      strokes.push(points);
      renderBoard();
      renderControls();
    },
    onCancel: () => {
      drawing = null;
      renderBoard();
      renderControls();
    }
  });

  function savePreferences() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
      storageOK = true;
    } catch (_) { storageOK = false; }
    $('storageWarning').hidden = storageOK;
  }
  function newRound() {
    deck = buildDeck(preferences);
    index = 0;
    document.querySelectorAll('#scriptChoices button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.script === preferences.script)));
    document.querySelectorAll('[name="forms"]').forEach(checkbox => { checkbox.checked = preferences.forms.includes(checkbox.value); });
    document.querySelectorAll('#orderChoices button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.order === preferences.order)));
    const formNames = { voiced: 'voiced', yoon: 'combinations', small: 'small' };
    $('practiceSelection').textContent = preferences.order === 'mixed'
      ? `One per kana · ${deck.length} prompts`
      : preferences.forms.length ? `Basics + ${preferences.forms.map(type => formNames[type]).join(', ')}` : `Basic kana only · ${deck.length} kana`;
    $('orderHelp').textContent = preferences.order === 'mixed'
      ? 'One random form per kana: ka or ga, never both. Basics are favored.'
      : 'Basics first, then the selected forms.';
    savePreferences();
    loadCurrent();
  }
  function releasePointer() {
    input.cancel(false);
    drawing = null;
  }
  function loadCurrent() {
    releasePointer();
    current = deck[index];
    template = getTemplate(current);
    strokes = [];
    reviewed = false;
    hintShown = false;
    reviewMessage = '';
    reviewWarning = false;
    const script = current.script === 'h' ? 'hiragana' : 'katakana';
    $('question').textContent = `Kana ${index + 1} of ${deck.length}`;
    $('promptScript').textContent = script;
    const pronunciation = current.hira === 'ぢ' ? 'ji' : current.hira === 'づ' ? 'zu' : current.roma;
    $('romaji').textContent = pronunciation;
    let detail = `${template.strokes.length} stroke${template.strokes.length === 1 ? '' : 's'}`;
    if (current.hira === 'ぢ') detail += ' · chi with dakuten';
    else if (current.hira === 'づ') detail += ' · tsu with dakuten';
    else if (current.hira === 'じ') detail += ' · shi with dakuten';
    else if (current.hira === 'ず') detail += ' · su with dakuten';
    $('promptDetail').textContent = detail;
    $('drawingArea').classList.toggle('wide', template.w > 109);
    board.setAttribute('viewBox', `0 0 ${template.w} 109`);
    board.dataset.kana = current.id;
    board.setAttribute('aria-label', `Drawing surface for ${pronunciation} in ${script}. Draw with your mouse, finger or stylus.`);
    renderGrid();
    renderBoard();
    renderControls();
    renderReferences();
    message('Draw, then check. Skip anytime.');
  }
  function message(text, warning = false) {
    const feedback = $('feedback');
    feedback.classList.toggle('warning', warning);
    if (warning) {
      const icon = document.createElement('span');
      icon.className = 'feedback-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '!';
      const emphasis = document.createElement('strong');
      emphasis.textContent = text;
      feedback.replaceChildren(icon, emphasis);
    } else {
      feedback.textContent = text;
    }
  }
  function renderGrid() {
    const grid = $('grid');
    grid.replaceChildren();
    for (const x of (template.w > 109 ? [54.5, 109, 163.5] : [54.5])) {
      el('path', { d: `M${x} 0 V109`, class: 'grid' }, grid);
    }
    el('path', { d: `M0 54.5 H${template.w}`, class: 'grid' }, grid);
  }
  function renderBoard() {
    const guides = $('guides'), ink = $('userInk');
    guides.replaceChildren();
    ink.replaceChildren();
    if (hintVisible()) {
      const outlines = el('g', { class: 'guide-outlines' }, guides);
      template.strokes.forEach(stroke => refPath(outlines, stroke, 'guide'));
      const labels = [];
      template.strokes.forEach((stroke, i) => {
        const start = stroke.start;
        el('circle', { cx: start.x, cy: start.y, r: 1.7, class: 'start-dot' }, guides);
        const positions = [[-4, -3], [4, -3], [-4, 7], [4, 7], [-8, 2], [8, 2]].map(([x, y]) => ({
          x: Math.max(4, Math.min(template.w - 4, start.x + x)),
          y: Math.max(9, Math.min(105, start.y + y))
        }));
        const position = positions.find(p => labels.every(q => Math.hypot(p.x - q.x, p.y - q.y) > 5)) || positions[0];
        labels.push(position);
        const label = el('text', { x: position.x, y: position.y, class: 'stroke-number', 'text-anchor': 'middle' }, guides);
        label.textContent = i + 1;
      });
    }
    for (const points of strokes) svgPath(ink, inkPath(points), 'ink');
    if (drawing) {
      const path = svgPath(ink, inkPath(drawing, false), 'ink');
      path.id = 'live';
    }
  }
  function renderControls() {
    $('strokeCount').textContent = `${strokes.length} stroke${strokes.length === 1 ? '' : 's'} drawn`;
    $('hint').setAttribute('aria-pressed', String(hintVisible()));
    $('hintLabel').textContent = hintVisible() ? 'Hide hint' : 'Show hint';
    $('undo').disabled = strokes.length === 0 && !drawing;
    $('clear').disabled = strokes.length === 0 && !drawing;
    $('check').disabled = !reviewed && (strokes.length === 0 || !!drawing);
    $('check').textContent = reviewed ? 'Next' : 'Check';
    $('check').title = reviewed ? 'Move to the next kana (N or K)' : 'Show the guide and review (K)';
    $('next').hidden = reviewed;
    document.querySelector('.actions').classList.toggle('reviewed', reviewed);
  }
  function renderReferences() {
    $('handwritingReferences').hidden = !hintVisible();
    if (!hintVisible()) return;
    renderReference($('animcjkReference'), current, 'animcjk');
    renderReference($('kleeReference'), current, 'klee');
  }
  function check() {
    if (reviewed) { next(); return; }
    if (!strokes.length || drawing) return;
    const result = checkDrawing(strokes, template);
    reviewed = true;
    hintShown = true;
    // Only a positive count and direction match can receive approval.
    reviewMessage = result.ok
      ? 'Count and directions look OK. Compare the shape.'
      : result.why || 'Compare the numbered strokes below.';
    reviewWarning = !result.ok && result.warning === true;
    message(reviewMessage, reviewWarning);
    renderBoard();
    renderControls();
    renderReferences();
  }
  function undo() {
    if (drawing) releasePointer();
    else if (strokes.length) strokes.pop();
    else return;
    reviewed = false;
    renderBoard();
    renderControls();
    message('Stroke removed.');
  }
  function clear() {
    releasePointer();
    strokes = [];
    reviewed = false;
    renderBoard();
    renderControls();
    message('Drawing cleared.');
  }
  function toggleHint() {
    hintShown = !hintShown;
    renderBoard();
    renderControls();
    renderReferences();
    if (reviewed) message(reviewMessage, reviewWarning);
    else message(hintVisible() ? 'Follow the numbered strokes.' : 'Hint hidden.');
  }
  function next() {
    if (index === deck.length - 1) newRound();
    else { index++; loadCurrent(); }
  }
  $('undo').addEventListener('click', undo);
  $('clear').addEventListener('click', clear);
  $('hint').addEventListener('click', toggleHint);
  $('next').addEventListener('click', next);
  $('check').addEventListener('click', check);
  $('scriptChoices').addEventListener('click', event => {
    const button = event.target.closest('button[data-script]');
    if (!button || button.dataset.script === preferences.script) return;
    preferences.script = button.dataset.script;
    newRound();
  });
  $('practiceOptions').addEventListener('change', event => {
    if (event.target.name !== 'forms') return;
    preferences.forms = [...document.querySelectorAll('[name="forms"]:checked')].map(checkbox => checkbox.value);
    newRound();
  });
  $('basicsOnly').addEventListener('click', () => {
    preferences.forms = [];
    preferences.order = 'basics-first';
    newRound();
  });
  $('orderChoices').addEventListener('click', event => {
    const button = event.target.closest('button[data-order]');
    if (!button || button.dataset.order === preferences.order) return;
    preferences.order = button.dataset.order;
    newRound();
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
    const action = { h: toggleHint, u: undo, c: clear, n: next, k: check }[event.key.toLowerCase()];
    if (action) { event.preventDefault(); action(); }
  });
  newRound();
  // Report the code that actually initialized, not just the HTML's release.
  const versionLabel = $('appVersion');
  if (versionLabel) versionLabel.textContent = `Version ${VERSION}`;
})();
