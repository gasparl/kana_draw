// Practice selection and ordering, separate from rendering and saved preferences.
(() => {
  'use strict';
  const { ALL } = KanaDraw.kana;
  const SMALL_BASE = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ' };
  const FORM_TYPES = ['voiced', 'yoon', 'small'];

  function normalizePreferences(saved = {}) {
    return {
      script: ['h', 'k', 'both'].includes(saved.script) ? saved.script : 'h',
      hint: saved.hint === true,
      forms: Array.isArray(saved.forms) ? FORM_TYPES.filter(type => saved.forms.includes(type)) : ['voiced', 'yoon'],
      order: saved.order === 'basics-first' ? 'basics-first' : 'mixed'
    };
  }

  function familyOf(item) {
    const first = [...item.hira.normalize('NFD')][0];
    return `${item.script}-${SMALL_BASE[first] || first}`;
  }

  function selectPool(preferences) {
    return ALL.filter(item => {
      if (preferences.script !== 'both' && item.script !== preferences.script) return false;
      if (item.type === 'basic') return true;
      if (!preferences.forms.includes(item.type)) return false;
      // Selecting combinations alone must not silently introduce voiced forms.
      return item.type !== 'yoon' || preferences.forms.includes('voiced') || !/[\u3099\u309a]/.test(item.hira.normalize('NFD'));
    });
  }

  function shuffle(items, random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function buildDeck(preferences, random = Math.random) {
    const pool = selectPool(preferences);
    if (preferences.order !== 'mixed') {
      return ['basic', ...FORM_TYPES].flatMap(type => shuffle(pool.filter(item => item.type === type), random));
    }
    const basics = shuffle(pool.filter(item => item.type === 'basic'), random);
    return basics.map(basic => {
      const variants = pool.filter(item => item.type !== 'basic' && familyOf(item) === familyOf(basic));
      // Each base family appears once per round. Usually keep its basic form;
      // occasionally substitute a selected voiced, combined, or small form.
      if (!variants.length || random() < .7) return basic;
      const types = FORM_TYPES.filter(type => variants.some(item => item.type === type));
      const type = types[Math.floor(random() * types.length)];
      const choices = variants.filter(item => item.type === type);
      return choices[Math.floor(random() * choices.length)];
    });
  }

  KanaDraw.practice = { normalizePreferences, selectPool, buildDeck, familyOf };
})();
