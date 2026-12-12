// Practice inventory and SVG geometry. Published source paths stay unaltered.
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const BASIC = [
    ['あいうえお', 'a i u e o'], ['かきくけこ', 'ka ki ku ke ko'],
    ['さしすせそ', 'sa shi su se so'], ['たちつてと', 'ta chi tsu te to'],
    ['なにぬねの', 'na ni nu ne no'], ['はひふへほ', 'ha hi fu he ho'],
    ['まみむめも', 'ma mi mu me mo'], ['やゆよ', 'ya yu yo'],
    ['らりるれろ', 'ra ri ru re ro'], ['わを', 'wa wo'], ['ん', 'n']
  ];
  const VOICED = [
    ['がぎぐげご', 'ga gi gu ge go'], ['ざじずぜぞ', 'za ji zu ze zo'],
    ['だぢづでど', 'da ji zu de do'], ['ばびぶべぼ', 'ba bi bu be bo'],
    ['ぱぴぷぺぽ', 'pa pi pu pe po'], ['ゔ', 'vu']
  ];
  const COMBINATIONS = [
    ['き', 'ky'], ['し', 'sh'], ['ち', 'ch'], ['に', 'ny'], ['ひ', 'hy'],
    ['み', 'my'], ['り', 'ry'], ['ぎ', 'gy'], ['じ', 'j'], ['び', 'by'], ['ぴ', 'py']
  ];
  const SMALL = [
    ['ぁ', 'a'], ['ぃ', 'i'], ['ぅ', 'u'], ['ぇ', 'e'], ['ぉ', 'o'],
    ['っ', 'tsu'], ['ゃ', 'ya'], ['ゅ', 'yu'], ['ょ', 'yo'], ['ゎ', 'wa']
  ];
  const katakana = text => [...text].map(char => String.fromCodePoint(char.codePointAt(0) + 96)).join('');
  const ALL = [];

  for (const script of ['h', 'k']) {
    const add = (hira, roma, type) => {
      const char = script === 'h' ? hira : katakana(hira);
      ALL.push({ id: `${script}-${char}`, script, char, hira, roma, type });
    };
    for (const [letters, readings] of BASIC) {
      [...letters].forEach((char, i) => add(char, readings.split(' ')[i], 'basic'));
    }
    for (const [letters, readings] of VOICED) {
      [...letters].forEach((char, i) => add(char, readings.split(' ')[i], 'voiced'));
    }
    for (const [char, reading] of COMBINATIONS) {
      ['ゃ', 'ゅ', 'ょ'].forEach((small, i) => add(char + small, reading + ['a', 'u', 'o'][i], 'yoon'));
    }
    for (const [char, reading] of SMALL) add(char, `small ${reading}`, 'small');
  }

  function el(name, attributes = {}, parent) {
    const element = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (parent) parent.append(element);
    return element;
  }

  function svgPath(parent, d, className) { return el('path', { d, class: className }, parent); }

  // Small glyphs already carry their correct size and placement in each source.
  // For a combination, only translate the second glyph; never shrink it again.
  function glyphLayout(item) {
    return [...item.char].map((char, i) => ({ char, x: i * 89 }));
  }

  // Measure actual SVG geometry, rather than relying on source side bearings.
  // Only translate: small kana retain their size and paired glyphs stay together.
  let measuringSVG;
  function centerOffset(group, width) {
    if (!measuringSVG) {
      measuringSVG = el('svg', { width: 0, height: 0, 'aria-hidden': 'true',
        style: 'position:absolute;visibility:hidden;pointer-events:none' }, document.body);
    }
    measuringSVG.append(group);
    const bounds = group.getBBox();
    group.remove();
    return { x: (width - bounds.width) / 2 - bounds.x, y: (109 - bounds.height) / 2 - bounds.y };
  }

  const cache = new Map();
  function getTemplate(item) {
    if (cache.has(item.id)) return cache.get(item.id);
    const strokes = glyphLayout(item).flatMap(({ char, x }) => {
      return KanaDraw.kanjivg[char].map(d => {
        const path = el('path', { d });
        const len = path.getTotalLength();
        const count = Math.max(28, Math.ceil(len / 2));
        const points = Array.from({ length: count }, (_, i) => {
          const point = path.getPointAtLength(len * i / (count - 1));
          return { x: point.x + x, y: point.y };
        });
        return { d, s: 1, x, y: 0, len, points, start: points[0] };
      });
    });
    const width = item.char.length > 1 ? 198 : 109;
    const group = el('g');
    strokes.forEach(stroke => refPath(group, stroke, ''));
    const offset = centerOffset(group, width);
    strokes.forEach(stroke => {
      stroke.x += offset.x;
      stroke.y += offset.y;
      stroke.points = stroke.points.map(p => ({ x: p.x + offset.x, y: p.y + offset.y }));
      stroke.start = stroke.points[0];
    });
    const template = { w: width, strokes };
    cache.set(item.id, template);
    return template;
  }

  function refPath(parent, stroke, className) {
    return el('path', { d: stroke.d, transform: `translate(${stroke.x} ${stroke.y}) scale(${stroke.s})`, class: className }, parent);
  }

  function renderReference(svg, item, source) {
    svg.replaceChildren();
    const width = item.char.length > 1 ? 198 : 109;
    svg.setAttribute('viewBox', `0 0 ${width} 109`);
    svg.setAttribute('aria-label', `${item.char}, ${source === 'animcjk' ? 'AnimCJK' : 'Klee One'} handwriting reference`);
    const scale = source === 'animcjk' ? 109 / 1024 : 1;
    const centered = el('g');
    for (const { char, x } of glyphLayout(item)) {
      const group = el('g', { transform: `translate(${x} 0) scale(${scale})`, fill: 'currentColor' }, centered);
      for (const d of KanaDraw[source][char]) el('path', { d }, group);
    }
    const offset = centerOffset(centered, width);
    centered.setAttribute('transform', `translate(${offset.x} ${offset.y})`);
    svg.append(centered);
  }

  KanaDraw.kana = { ALL, getTemplate, el, svgPath, refPath, renderReference };
})();
