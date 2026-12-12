// Practice state, input handling, and rendering.
(() => {
  'use strict';
  const { getTemplate, el, svgPath, refPath, renderReference } = KanaDraw.kana;
  const { checkDrawing } = KanaDraw.matcher;
  const { normalizePreferences, selectPool, buildDeck } = KanaDraw.practice;
  const { smoothPath, createInput } = KanaDraw.drawing;
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'kanaDrawOffline.v2';
  let storageOK = true;
  function readPreferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') return saved;
      const previous = JSON.parse(localStorage.getItem('kanaDrawOffline.v1') || 'null');
      return { script: previous?.settings?.script };
    } catch (_) {
      storageOK = false;
      return {};
    }
  }
  const saved = readPreferences();
  const preferences = normalizePreferences(saved);
  let deck = [], index = 0, current, template;
  let strokes = [], drawing = null;
  const completed = new Set();
  const board = $('board');
  const input = createInput(board, {
    canStart: () => !!template,
    onStart: points => {
      completed.delete(current.id);
      drawing = points;
      message('Keep drawing, or check when you’re ready.');
      renderBoard();
      renderControls();
    },
    onPaint: points => {
      $('live')?.setAttribute('d', smoothPath(points));
      if (points.length > 1) $('liveDot')?.remove();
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
  function isComplete() { return completed.has(current.id); }
  function newRound() {
    deck = buildDeck(preferences);
    index = 0;
    completed.clear();
    document.querySelectorAll('#scriptChoices button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.script === preferences.script)));
    document.querySelectorAll('[name="forms"]').forEach(checkbox => { checkbox.checked = preferences.forms.includes(checkbox.value); });
    document.querySelectorAll('#orderChoices button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.order === preferences.order)));
    const formNames = { voiced: 'voiced', yoon: 'combinations', small: 'small' };
    $('practiceSelection').textContent = preferences.order === 'mixed'
      ? `One per kana · ${deck.length} prompts`
      : preferences.forms.length ? `Basics + ${preferences.forms.map(type => formNames[type]).join(', ')}` : `Basic kana only · ${deck.length} kana`;
    $('orderHelp').textContent = preferences.order === 'mixed'
      ? `One form per base kana, chosen at random: ka or ga, never both. ${deck.length} prompts per round; basic forms are favored.`
      : `Practice the ${preferences.script === 'both' ? 92 : 46} basics first, then the added forms. ${selectPool(preferences).length} kana selected.`;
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
    const script = current.script === 'h' ? 'hiragana' : 'katakana';
    $('question').textContent = `Kana ${index + 1} of ${deck.length}`;
    $('promptLabel').textContent = `Write in ${script}`;
    const pronunciation = current.hira === 'ぢ' ? 'ji' : current.hira === 'づ' ? 'zu' : current.roma;
    $('romaji').textContent = pronunciation;
    let detail = `${template.strokes.length} stroke${template.strokes.length === 1 ? '' : 's'}`;
    if (current.hira === 'ぢ') detail += ' · chi with dakuten';
    else if (current.hira === 'づ') detail += ' · tsu with dakuten';
    else if (current.hira === 'じ') detail += ' · shi with dakuten';
    else if (current.hira === 'ず') detail += ' · su with dakuten';
    else if (current.type === 'small') detail += ' · keep it small';
    else if (current.type === 'yoon') detail += ' · second kana is small';
    $('promptDetail').textContent = detail;
    $('practiceStage').textContent = { basic: 'Basic kana', voiced: 'Voiced kana', yoon: 'Combination', small: 'Small kana' }[current.type];
    $('drawingArea').classList.toggle('wide', template.w > 109);
    board.setAttribute('viewBox', `0 0 ${template.w} 109`);
    board.dataset.kana = current.id;
    board.setAttribute('aria-label', `Drawing surface for ${pronunciation} in ${script}. Draw with your mouse, finger or stylus.`);
    renderGrid();
    renderBoard();
    renderControls();
    renderReferences();
    message(preferences.hint ? 'Start near each numbered dot, in order.' : 'Draw freely. Check when you’re ready, or skip anytime.');
  }
  function message(text, kind = '') {
    $('feedback').textContent = text;
    $('feedback').className = 'feedback' + (kind ? ' ' + kind : '');
  }
  function renderGrid() {
    const grid = $('grid');
    grid.replaceChildren();
    for (const x of (template.w > 109 ? [54.5, 109, 143.5] : [54.5])) {
      el('path', { d: `M${x} 0 V109`, class: 'grid' }, grid);
    }
    el('path', { d: `M0 54.5 H${template.w}`, class: 'grid' }, grid);
  }
  function renderBoard() {
    const guides = $('guides'), ink = $('userInk');
    guides.replaceChildren();
    ink.replaceChildren();
    if (preferences.hint) {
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
    for (const points of strokes) {
      svgPath(ink, smoothPath(points), 'ink');
      if (points.length === 1) el('circle', { cx: points[0].x, cy: points[0].y, r: 1.25, fill: 'var(--ink)' }, ink);
    }
    if (drawing) {
      const path = svgPath(ink, smoothPath(drawing), 'ink');
      path.id = 'live';
      if (drawing.length === 1) el('circle', { cx: drawing[0].x, cy: drawing[0].y, r: 1.25, fill: 'var(--ink)', id: 'liveDot' }, ink);
    }
  }
  function renderControls() {
    $('strokeCount').textContent = `${strokes.length} stroke${strokes.length === 1 ? '' : 's'} drawn`;
    $('completed').textContent = `${completed.size} completed`;
    $('hint').setAttribute('aria-pressed', String(preferences.hint));
    $('hintLabel').textContent = preferences.hint ? 'Hide hint' : 'Show hint';
    $('undo').disabled = strokes.length === 0 && !drawing;
    $('clear').disabled = strokes.length === 0 && !drawing;
    $('check').disabled = strokes.length === 0 || !!drawing;
  }
  function renderReferences() {
    $('handwritingReferences').hidden = !preferences.hint;
    if (!preferences.hint) return;
    renderReference($('animcjkReference'), current, 'animcjk');
    renderReference($('kleeReference'), current, 'klee');
  }
  function check() {
    if (!strokes.length || drawing) return;
    const result = checkDrawing(strokes, template);
    if (result.ok) {
      completed.add(current.id);
      message('Nice work. You can move on whenever you’re ready.', 'success');
    } else {
      completed.delete(current.id);
      message(result.why, 'retry');
    }
    renderControls();
  }
  function undo() {
    if (drawing) releasePointer();
    else if (strokes.length) strokes.pop();
    else return;
    completed.delete(current.id);
    renderBoard();
    renderControls();
    message('Stroke removed. Give it another try.');
  }
  function clear() {
    releasePointer();
    strokes = [];
    completed.delete(current.id);
    renderBoard();
    renderControls();
    message('A fresh start. Draw whenever you’re ready.');
  }
  function toggleHint() {
    preferences.hint = !preferences.hint;
    savePreferences();
    renderBoard();
    renderControls();
    renderReferences();
    if (isComplete()) message('Nice work. You can move on whenever you’re ready.', 'success');
    else message(preferences.hint ? 'Start near each numbered dot, in order.' : 'Hint hidden. Keep drawing at your own pace.');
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
})();
