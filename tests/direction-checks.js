// Lenient stroke-count, endpoint-direction and relative-start-position checks.
(() => {
  const { ALL, getTemplate } = KanaDraw.kana;
  const { checkDrawing } = KanaDraw.matcher;
  let checks = 0, oppositeStarts = 0, oppositeEnds = 0;
  function check(condition, name) {
    if (!condition) throw new Error(name);
    checks++;
  }
  const horizontal = { strokes: [{ points: [{ x: 0, y: 0 }, { x: 40, y: 0 }] }] };
  const vertical = { strokes: [{ points: [{ x: 0, y: 0 }, { x: 0, y: 40 }] }] };
  const forward = [{ x: 0, y: 0 }, { x: 40, y: 0 }];
  const down = [{ x: 0, y: 0 }, { x: 0, y: 40 }];
  const passes = (strokes, template) => {
    const result = checkDrawing(strokes, template);
    return result.ok && result.why === '';
  };
  const doesNotApprove = result => !result.ok && !!result.why && !/\bOK\b/.test(result.why);

  // Reflect only the final part about its first point. This preserves arc
  // length and the initial motion while making the final motion opposite.
  function reverseTail(points) {
    const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.y - points[index].y));
    const cutoff = lengths.reduce((sum, length) => sum + length, 0) * .6;
    const result = [points[0]];
    let travelled = 0, pivot;
    for (let i = 1; i < points.length; i++) {
      const length = lengths[i - 1];
      if (!pivot && travelled + length >= cutoff) {
        const t = length ? (cutoff - travelled) / length : 0;
        pivot = {
          x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
          y: points[i - 1].y + (points[i].y - points[i - 1].y) * t
        };
        result.push(pivot);
      }
      result.push(pivot ? { x: 2 * pivot.x - points[i].x, y: 2 * pivot.y - points[i].y } : points[i]);
      travelled += length;
    }
    return result;
  }

  function omitTail(points, fraction) {
    const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.y - points[index].y));
    const cutoff = lengths.reduce((sum, length) => sum + length, 0) * (1 - fraction);
    const result = [points[0]];
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const length = lengths[i - 1];
      if (travelled + length >= cutoff) {
        const t = length ? (cutoff - travelled) / length : 0;
        result.push({ x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t });
        break;
      }
      result.push(points[i]);
      travelled += length;
    }
    return result;
  }

  for (const candidate of ALL) {
    const template = getTemplate(candidate);
    const strokes = template.strokes.map(stroke => stroke.points);
    check(passes(strokes, template), `Canonical endpoint directions: ${candidate.id}`);
    for (const scale of [.15, .5, 2, 8]) {
      const moved = strokes.map(points => points.map(point => ({
        x: point.x * scale + 900,
        y: point.y * scale - 450
      })));
      check(passes(moved, template), `Whole-figure position and scale: ${candidate.id}/${scale}`);
    }
    const uneven = strokes.map(points => points.flatMap((point, index) => {
      const next = points[index + 1];
      if (!next || index % 3) return [point];
      return [point, ...[.01, .02, .04, .2, .8].map(t => ({ x: point.x + (next.x - point.x) * t, y: point.y + (next.y - point.y) * t }))];
    }));
    check(passes(uneven, template), `Irregular event spacing: ${candidate.id}`);
    const missing = checkDrawing(strokes.slice(0, -1), template);
    check(doesNotApprove(missing) && missing.why === `Expected ${strokes.length} stroke${strokes.length === 1 ? '' : 's'}; you drew ${strokes.length - 1}.`, `Missing stroke is not approved: ${candidate.id}`);
    const extra = checkDrawing([...strokes, forward], template);
    check(doesNotApprove(extra) && extra.why === `Expected ${strokes.length} stroke${strokes.length === 1 ? '' : 's'}; you drew ${strokes.length + 1}.`, `Extra stroke is not approved: ${candidate.id}`);
    for (let index = 0; index < strokes.length; index++) {
      const backwards = [...strokes];
      const start = strokes[index][0];
      backwards[index] = strokes[index].map(point => ({ x: 2 * start.x - point.x, y: 2 * start.y - point.y }));
      const result = checkDrawing(backwards, template);
      check(!result.ok && result.why.startsWith(`Stroke ${index + 1} usually starts `), `Opposite initial direction: ${candidate.id}/${index + 1}`);
      oppositeStarts++;
      const wrongEnding = [...strokes];
      wrongEnding[index] = reverseTail(strokes[index]);
      const endingResult = checkDrawing(wrongEnding, template);
      check(!endingResult.ok && endingResult.why.startsWith(`Stroke ${index + 1} usually ends `), `Opposite final direction: ${candidate.id}/${index + 1}`);
      oppositeEnds++;
    }
  }
  for (let angle = -70; angle <= 70; angle += 10) {
    const radians = angle * Math.PI / 180;
    check(passes([[{ x: 600, y: -400 }, { x: 600 + 40 * Math.cos(radians), y: -400 + 40 * Math.sin(radians) }]], horizontal), `Lenient initial angle ${angle}`);
    check(passes([[{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30 + 10 * Math.cos(radians), y: 10 * Math.sin(radians) }]], horizontal), `Lenient final angle ${angle}`);
  }
  // Keep the opposite end horizontal so these isolate the starting and ending
  // tolerances from one another.
  function angledStart(angle) {
    const radians = angle * Math.PI / 180;
    const turn = { x: 60 * Math.cos(radians), y: 60 * Math.sin(radians) };
    return [{ x: 0, y: 0 }, turn, { x: turn.x + 40, y: turn.y }];
  }
  for (const angle of [-80, 80]) {
    check(passes([angledStart(angle)], horizontal), `Broad starting direction ${angle}`);
    const radians = angle * Math.PI / 180;
    const ending = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60 + 40 * Math.cos(radians), y: 40 * Math.sin(radians) }];
    check(passes([ending], horizontal), `Broad ending direction ${angle}`);
  }
  for (const angle of [-100, 100, 180]) {
    const result = checkDrawing([angledStart(angle)], horizontal);
    check(!result.ok && result.warning && result.why.startsWith('Stroke 1 usually starts '), `Clearly wrong starting direction ${angle}`);
    const radians = angle * Math.PI / 180;
    const ending = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60 + 40 * Math.cos(radians), y: 40 * Math.sin(radians) }];
    const endingResult = checkDrawing([ending], horizontal);
    check(!endingResult.ok && endingResult.warning && endingResult.why.startsWith('Stroke 1 usually ends '), `Clearly wrong ending direction ${angle}`);
  }
  // The old first-15% window sees leftward motion here. The first 30% sees
  // the sustained rightward movement after the finger settles.
  check(passes([[{ x: 0, y: 0 }, { x: -4, y: 0 }, { x: 32, y: 0 }]], horizontal), 'A short reversed touchdown is outweighed by the longer starting segment');
  const smallHook = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 37, y: 0 }];
  check(passes([forward], { strokes: [{ points: smallHook }] }), 'A small hook in the reference does not require the drawing to turn back');
  check(passes([smallHook], horizontal), 'A small hook in the drawing does not reverse its overall ending direction');
  for (const [template, line] of [[horizontal, [{ x: 40, y: 10 }, { x: 0, y: 10 }]], [vertical, [{ x: 10, y: 40 }, { x: 10, y: 0 }]]]) {
    const result = checkDrawing([line], template);
    check(!result.ok && result.why.startsWith('Stroke 1 usually starts '), 'An unmistakably opposite start gives a suggestion');
    oppositeStarts++;
  }
  const sequence = { strokes: [...horizontal.strokes, ...vertical.strokes] };
  const secondWrong = checkDrawing([forward, [{ x: 80, y: 100 }, { x: 80, y: 60 }]], sequence);
  check(!secondWrong.ok && secondWrong.why.startsWith('Stroke 2 usually starts down.'), 'Directions follow numbered stroke order');
  const swapped = checkDrawing([down, forward], sequence);
  check(!swapped.ok && swapped.why.startsWith('Stroke 1 usually starts '), 'Correct directions in the wrong order are not approved');
  const secondEndWrong = checkDrawing([forward, [{ x: 80, y: 0 }, { x: 80, y: 30 }, { x: 80, y: 20 }]], sequence);
  check(!secondEndWrong.ok && secondEndWrong.why.startsWith('Stroke 2 usually ends down.'), 'Ending directions follow numbered stroke order');
  for (const strokes of [[], [forward, forward], [[{ x: 0, y: 0 }]], [[{ x: 0, y: 0 }, { x: .1, y: .1 }]], [[]]]) {
    check(doesNotApprove(checkDrawing(strokes, horizontal)), 'Missing, extra, empty and tiny strokes never get approval');
  }
  for (const template of [undefined, { strokes: [] }, { strokes: [{ points: [] }] }]) {
    check(doesNotApprove(checkDrawing([forward], template)), 'Unavailable reference directions never get approval');
  }
  const invalid = [null, { x: NaN, y: 1 }, { x: 1, y: Infinity }];
  check(passes([[...invalid, ...forward, ...invalid]], horizontal), 'Invalid pointer samples do not obscure a valid stroke');
  check(passes([forward], { strokes: [{ points: [...invalid, ...forward, ...invalid] }] }), 'Invalid reference samples do not obscure a valid stroke');
  check(doesNotApprove(checkDrawing([invalid], horizontal)), 'A stroke containing only invalid samples is never approved');
  const scribble = Array.from({ length: 101 }, (_, index) => ({ x: index % 2, y: 0 }));
  check(doesNotApprove(checkDrawing([[...scribble, { x: 40, y: 0 }]], horizontal)), 'An unclear scribbled start is not approved');
  check(doesNotApprove(checkDrawing([[{ x: -40, y: 0 }, ...scribble]], horizontal)), 'An unclear scribbled ending is not approved');
  for (const jitter of [.05, .1, .2, .3]) {
    const start = [{ x: 0, y: 0 }, { x: -jitter, y: jitter }, { x: jitter, y: -jitter }, { x: 0, y: 0 }, { x: .5, y: 0 }, { x: 1, y: 0 }];
    const end = [{ x: 40, y: 0 }, { x: 40 + jitter, y: -jitter }, { x: 40 - jitter, y: jitter }, { x: 40, y: 0 }];
    check(passes([[...start, { x: 40, y: 0 }]], horizontal), `Touchdown jitter ${jitter}`);
    check(passes([[{ x: 0, y: 0 }, ...end]], horizontal), `Liftoff jitter ${jitter}`);
    check(passes([[...start, ...end]], horizontal), `Touchdown and liftoff jitter ${jitter}`);
  }
  const lateReversal = checkDrawing([[{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 20, y: 0 }]], horizontal);
  check(!lateReversal.ok && lateReversal.why.startsWith('Stroke 1 usually ends '), 'A clear late reversal is not approved');
  check(passes([[{ x: 0, y: 0 }, { x: 25, y: 0 }, { x: 40, y: 8 }, { x: 60, y: -8 }, { x: 75, y: 0 }, { x: 100, y: 0 }]], horizontal), 'Middle curves remain flexible when both endpoint directions match');
  check(passes([[{ x: 20, y: 30 }, { x: 20.2, y: 30 }, { x: 21, y: 30 }]], horizontal), 'Very small figures with clear directions remain acceptable');
  for (const id of ['h-け', 'h-に', 'h-は', 'h-ほ', 'h-り']) {
    const template = getTemplate(ALL.find(item => item.id === id));
    const original = template.strokes.map(stroke => stroke.points);
    for (const fraction of [.05, .1]) {
      const withoutHook = original.map((points, index) => index ? points : omitTail(points, fraction));
      check(passes(withoutHook, template), `A small terminal hook may be omitted from ${id}: ${fraction}`);
      check(passes(original, { strokes: withoutHook.map(points => ({ points })) }), `A small terminal hook may be added to ${id}: ${fraction}`);
    }
  }

  const horizontalAt = y => [{ x: 0, y }, { x: 80, y }];
  const verticalAt = x => [{ x, y: 0 }, { x, y: 80 }];
  const positionCases = [
    { axis: 'above/below', strokes: [horizontalAt(0), horizontalAt(40)], near: [horizontalAt(22), horizontalAt(18)] },
    { axis: 'left/right', strokes: [verticalAt(0), verticalAt(40)], near: [verticalAt(22), verticalAt(18)] }
  ];
  for (const { axis, strokes, near } of positionCases) {
    const template = { strokes: strokes.map(points => ({ points })) };
    check(passes(strokes, template), `Normal ${axis} start order`);
    check(passes(near, template), `A small ${axis} start-order inversion remains lenient`);
    for (const scale of [.15, 1, 8]) {
      const transform = points => points.map(point => ({ x: point.x * scale + 317, y: point.y * scale - 481 }));
      check(passes(strokes.map(transform), template), `${axis} checks ignore whole-figure translation and scale ${scale}`);
      const result = checkDrawing([...strokes].reverse().map(transform), template);
      check(doesNotApprove(result) && result.warning === true, `Clearly reversed ${axis} starts warn despite matching count/directions ${scale}`);
    }
  }
  // A thin glyph's tiny axis must not turn a few units of handwriting variation
  // into a large normalized displacement. Close/tied starts are not ordered.
  for (const makeStroke of [horizontalAt, verticalAt]) {
    for (const separation of [0, 4]) {
      const strokes = [makeStroke(0), makeStroke(separation)];
      const template = { strokes: strokes.map(points => ({ points })) };
      check(passes([...strokes].reverse(), template), `Close or tied starts in a thin glyph are not graded: ${separation}`);
    }
  }
  return { checks, templates: ALL.length, oppositeStarts, oppositeEnds };
})()
