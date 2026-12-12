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

  // Measure each source once so placement follows the visible handwriting,
  // rather than font bearings or differences between source coordinate systems.
  let measuringSVG;
  const glyphBounds = new Map();
  function measureGlyph(source, char) {
    const key = `${source}-${char}`;
    if (glyphBounds.has(key)) return glyphBounds.get(key);
    if (!measuringSVG) {
      measuringSVG = el('svg', { width: 0, height: 0, 'aria-hidden': 'true',
        style: 'position:absolute;visibility:hidden;pointer-events:none' }, document.body);
    }
    const group = el('g', {}, measuringSVG);
    for (const d of KanaDraw[source][char]) el('path', { d }, group);
    const bounds = group.getBBox();
    group.remove();
    glyphBounds.set(key, bounds);
    return bounds;
  }

  function glyphLayout(item, source) {
    return [...item.char].map((char, i) => {
      const small = item.type === 'yoon' && i === 1;
      // Native small glyphs are still about 80% of full size. Reduce them to
      // roughly half size for handwriting, low and left in their own square.
      // See the Yokohama teaching reference linked in README.md.
      const scale = (source === 'animcjk' ? 109 / 1024 : 1) * (small ? .65 : 1);
      const bounds = measureGlyph(source, char);
      return {
        char, scale,
        x: (i + (small ? .25 : .5)) * 109 - (bounds.x + bounds.width / 2) * scale,
        y: (small ? .75 : .5) * 109 - (bounds.y + bounds.height / 2) * scale
      };
    });
  }

  const cache = new Map();
  function getTemplate(item) {
    if (cache.has(item.id)) return cache.get(item.id);
    const strokes = glyphLayout(item, 'kanjivg').flatMap(({ char, x, y, scale }) => {
      return KanaDraw.kanjivg[char].map(d => {
        const path = el('path', { d });
        const len = path.getTotalLength();
        const count = Math.max(28, Math.ceil(len / 2));
        const points = Array.from({ length: count }, (_, i) => {
          const point = path.getPointAtLength(len * i / (count - 1));
          return { x: point.x * scale + x, y: point.y * scale + y };
        });
        return { d, x, y, scale, points, start: points[0] };
      });
    });
    const template = { w: [...item.char].length * 109, strokes };
    cache.set(item.id, template);
    return template;
  }

  function refPath(parent, stroke, className) {
    return el('path', { d: stroke.d, transform: `translate(${stroke.x} ${stroke.y}) scale(${stroke.scale})`, class: className }, parent);
  }

  function renderReference(svg, item, source) {
    svg.replaceChildren();
    const width = [...item.char].length * 109;
    svg.setAttribute('viewBox', `0 0 ${width} 109`);
    svg.setAttribute('aria-label', `${item.char}, ${source === 'animcjk' ? 'AnimCJK' : 'Klee One'} handwriting reference`);
    const layout = el('g', {}, svg);
    for (const { char, x, y, scale } of glyphLayout(item, source)) {
      const group = el('g', { transform: `translate(${x} ${y}) scale(${scale})`, fill: 'currentColor' }, layout);
      for (const d of KanaDraw[source][char]) el('path', { d }, group);
    }
  }

  KanaDraw.kana = { ALL, getTemplate, el, svgPath, refPath, renderReference };
})();
