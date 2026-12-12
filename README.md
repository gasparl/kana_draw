# Kana Draw

Open **index.html** in a browser. No installation, build step, server, or internet
connection is needed. Keep the HTML, CSS, JavaScript, and license folders together.

Choose Hiragana, Katakana, or Both. Start with the 46 basic kana per script;
Options can add 26 voiced forms, 10 small kana, and 33 standard yōon combinations.
Voiced combinations require both Voiced and Combinations to be selected.

- **Basics first** practices all selected forms, with the basic set first.
- **One per kana** visits each base family once per round, randomly choosing
  a basic or enabled variant. You get ka or ga, never both; ki, gi, kya, etc.
  also share one family. Basic forms are favored. Rounds have 46 prompts per script.

Draw freely, then press **Check** whenever you want feedback—even after the first
stroke. **Skip** is always available. Nothing is graded automatically or erased
after a check. You can continue drawing, undo, or clear after any result.
The checker compares whole-drawing geometry with tolerance for size and position,
then checks that each stroke starts near its numbered dot in the expected order.
It uses the same alignment for the entire drawing, with generous start tolerances
and smaller tolerances for short accents. Accidental lifts can split a stroke into
consecutive pieces if they continue nearby; retracing the current stroke is also
allowed. A completed silhouette alone does not
pass when its strokes start at the wrong ends or are drawn in the wrong order.
It is a forgiving practice aid, not a general handwriting recognizer.

**Show hint** reveals the KanjiVG overlay, a numbered start marker for every
stroke, and two handwriting references below the practice area. The choice persists
across prompts and browser visits. Shortcuts: **H** hint, **U** undo, **C** clear,
**N** skip, **K** check.

## Files

- `index.html`: page structure and accessible controls.
- `styles.css`: responsive layout and light/dark themes.
- `js/app.js`: practice state, preferences, and UI updates.
- `js/practice.js`: basic/optional form selection and one-per-family rounds.
- `js/drawing.js`: pointer lifecycle, raw samples, and smooth display paths.
- `js/kana.js`: kana inventory, template composition, and reference rendering.
- `js/stroke-matcher.js`: whole-drawing geometry checks, independent of the UI.
- `js/*-data.js`: bundled drawings from three published sources.
- `scripts/build-handwriting.py`: reproducible data extraction from pinned revisions.
- `licenses/` and `THIRD_PARTY.md`: source credits, transformations, and licenses.
- `tests/`: browser checks for recognition, reference coverage, input, and persistence.

Scripts are scoped and loaded with `defer` in dependency order. Classic scripts
and static data intentionally support opening `index.html` directly with `file://`;
there are no module imports, runtime fetches, external fonts, or package dependencies.

## Handwriting sources

The overlay and checker use original KanjiVG stroke paths, including native small
and voiced glyphs. AnimCJK supplies a second regular-script rendering. Klee One
supplies a pen-style typeface rendering. These styles are identified separately;
the Klee One examples are not presented as a stroke-order authority.

All 164 individual glyphs required by the 230 practice items exist in every source.
Combined kana translate the small glyph without shrinking it a second time.
Each complete guide and reference is centered using its actual SVG bounds;
proportions and the relative size of small kana are preserved.
See [THIRD_PARTY.md](THIRD_PARTY.md) for exact revisions and licenses.

## Touch input

The board uses Pointer Events with pointer capture, optional coalesced samples,
and one display update per animation frame. Midpoint curves smooth the displayed
ink while preserving sharp turns and the final fingertip position. Checking uses
the raw coordinates. Additional fingers are ignored; cancellation, viewport changes,
and lost capture discard only the unfinished gesture. Browser scrolling remains
available outside the board, and mobile controls have large touch targets.

Relevant platform documentation: [coalesced pointer events](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getCoalescedEvents),
[touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action),
and [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame).

To regenerate the reference data, use Python 3 with `fonttools` installed and run:

```sh
python3 scripts/build-handwriting.py
```

This development command downloads the pinned source files and caches them under
the system temporary directory. Generated assets are included with the app;
users never need to run the builder. Source datasets retain their respective licenses.

## Browser checks

With Chrome/Chromium and the Python `websockets` package available:

```sh
python3 tests/browser.py
```

The runner starts an isolated temporary browser profile, opens the app directly
from disk with networking disabled, checks all 230 practice items and three source
datasets, exercises touch input and storage fallbacks, and verifies narrow layouts.
It closes its browser afterward. Set `KANA_SCREENSHOTS` to a directory to save
desktop, phone, combined-kana, and dark-mode screenshots during the run.
