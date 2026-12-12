// Advisory-only initial-direction checks, evaluated in the real practice page.
(() => {
  const { ALL, getTemplate } = KanaDraw.kana;
  const { checkDrawing } = KanaDraw.matcher;
  let checks = 0, oppositeStarts = 0;
  function check(condition, name) {
    if (!condition) throw new Error(name);
    checks++;
  }
  const horizontal = { strokes: [{ points: [{ x: 0, y: 0 }, { x: 40, y: 0 }] }] };
  const vertical = { strokes: [{ points: [{ x: 0, y: 0 }, { x: 0, y: 40 }] }] };
  const forward = [{ x: 0, y: 0 }, { x: 40, y: 0 }];
  for (const candidate of ALL) {
    const template = getTemplate(candidate);
    const strokes = template.strokes.map(stroke => stroke.points);
    check(checkDrawing(strokes, template).ok, `Canonical directions: ${candidate.id}`);
    for (const scale of [.15, .5, 2, 8]) {
      const moved = strokes.map((points, index) => points.map(point => ({
        x: point.x * scale + 900 + index * 75,
        y: point.y * scale - 450 - index * 75
      })));
      check(checkDrawing(moved, template).ok, `Independent position and scale: ${candidate.id}/${scale}`);
    }
    // Keep the beginning but replace everything after its first ten units with
    // unrelated geometry. Only the starting motion is relevant to this check.
    const changedTails = strokes.map(points => {
      const prefix = [points[0]];
      let travelled = 0;
      for (let i = 1; i < points.length; i++) {
        travelled += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
        prefix.push(points[i]);
        if (travelled >= 10) break;
      }
      return [...prefix, { x: 500, y: -300 }, { x: -250, y: 700 }];
    });
    check(checkDrawing(changedTails, template).ok, `Later geometry is not graded: ${candidate.id}`);
    const uneven = strokes.map(points => points.flatMap((point, index) => {
      const next = points[index + 1];
      if (!next || index % 3) return [point];
      return [point, ...[.01, .02, .04, .2, .8].map(t => ({ x: point.x + (next.x - point.x) * t, y: point.y + (next.y - point.y) * t }))];
    }));
    check(checkDrawing(uneven, template).ok, `Irregular event spacing: ${candidate.id}`);
    for (let index = 0; index < strokes.length; index++) {
      const backwards = [...strokes];
      const start = strokes[index][0];
      backwards[index] = strokes[index].map(point => ({ x: 2 * start.x - point.x, y: 2 * start.y - point.y }));
      const result = checkDrawing(backwards, template);
      check(!result.ok && result.why.startsWith(`Stroke ${index + 1} usually starts `), `Opposite initial direction: ${candidate.id}/${index + 1}`);
      oppositeStarts++;
    }
  }
  for (let angle = -70; angle <= 70; angle += 10) {
    const radians = angle * Math.PI / 180;
    check(checkDrawing([[{ x: 600, y: -400 }, { x: 600 + 40 * Math.cos(radians), y: -400 + 40 * Math.sin(radians) }]], horizontal).ok, `Lenient angle ${angle}`);
  }
  for (const [template, line] of [[horizontal, [{ x: 40, y: 10 }, { x: 0, y: 10 }]], [vertical, [{ x: 10, y: 40 }, { x: 10, y: 0 }]]]) {
    const result = checkDrawing([line], template);
    check(!result.ok && result.why.startsWith('Stroke 1 usually starts '), 'An unmistakably opposite start gives a suggestion');
    oppositeStarts++;
  }
  const sequence = { strokes: [...horizontal.strokes, ...vertical.strokes] };
  const secondWrong = checkDrawing([forward, [{ x: 80, y: 100 }, { x: 80, y: 60 }]], sequence);
  check(!secondWrong.ok && secondWrong.why.startsWith('Stroke 2 usually starts down.'), 'Directions follow numbered stroke order');
  for (const strokes of [[], [forward, forward], [[{ x: 0, y: 0 }]], [[{ x: 0, y: 0 }, { x: .1, y: .1 }]]]) {
    const result = checkDrawing(strokes, horizontal);
    check(result.ok && result.why === 'Compare the numbered strokes below.', 'Missing, extra and tiny strokes have neutral feedback');
  }
  for (const jitter of [.05, .1, .2, .3]) {
    const points = [{ x: 0, y: 0 }, { x: -jitter, y: jitter }, { x: jitter, y: -jitter }, { x: 0, y: 0 }, { x: .5, y: 0 }, { x: 1, y: 0 }, { x: 40, y: 0 }];
    check(checkDrawing([points], horizontal).ok, `Touchdown jitter ${jitter}`);
  }
  check(checkDrawing([[{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: -900 }]], horizontal).ok, 'A later reversal is not graded');
  check(checkDrawing([[{ x: 20, y: 30 }, { x: 20.2, y: 30 }, { x: 21, y: 30 }]], horizontal).ok, 'Very small figures remain acceptable');
  return { checks, templates: ALL.length, oppositeStarts };
})()
