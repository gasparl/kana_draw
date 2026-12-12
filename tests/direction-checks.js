// Lenient stroke-count and endpoint-direction checks in the real practice page.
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

  // Reflect only the last quarter about its first point. This preserves arc
  // length and the initial motion while making the final motion opposite.
  function reverseTail(points) {
    const lengths = points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.y - points[index].y));
    const cutoff = lengths.reduce((sum, length) => sum + length, 0) * .75;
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

  for (const candidate of ALL) {
    const template = getTemplate(candidate);
    const strokes = template.strokes.map(stroke => stroke.points);
    check(passes(strokes, template), `Canonical endpoint directions: ${candidate.id}`);
    for (const scale of [.15, .5, 2, 8]) {
      const moved = strokes.map((points, index) => points.map(point => ({
        x: point.x * scale + 900 + index * 75,
        y: point.y * scale - 450 - index * 75
      })));
      check(passes(moved, template), `Independent position and scale: ${candidate.id}/${scale}`);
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
  return { checks, templates: ALL.length, oppositeStarts, oppositeEnds };
})()
