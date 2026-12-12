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

Draw freely, then press **Check** whenever you want to compare—even after the
first stroke. It reveals the numbered guide and handwriting references, says **OK**,
and changes the main button to **Next**. A broad initial-direction check may add
one gentle suggestion. Position, scale, later curves, stroke count, and the final
shape are yours to judge. Every review allows Next; there are no scores or saved
attempts. **Skip** is available before checking. Drawing, Undo, and Clear remain
available after reviewing.

**Show hint** can reveal the guide anytime. A manually chosen hint preference
persists across prompts; an automatic reveal during Check applies only to the
current prompt. Only practice preferences are stored locally, never drawings or
review results. Shortcuts: **H** hint, **U** undo, **C** clear, **N** next,
**K** check / next.

## Files

- `index.html`: page structure and accessible controls.
- `styles.css`: responsive layout and light/dark themes.
- `js/app.js`: practice state, preferences, and UI updates.
- `js/practice.js`: basic/optional form selection and one-per-family rounds.
- `js/drawing.js`: pointer lifecycle, pressure/timing samples, and brush rendering.
- `js/vendor/perfect-freehand.js`: locally bundled MIT-licensed stroke outlines.
- `js/kana.js`: kana inventory, template composition, and reference rendering.
- `js/stroke-matcher.js`: advisory initial-direction comparisons, independent of the UI.
- `js/*-data.js`: bundled drawings from three published sources.
- `scripts/build-handwriting.py`: reproducible data extraction from pinned revisions.
- `licenses/` and `THIRD_PARTY.md`: source credits, transformations, and licenses.
- `tests/`: browser checks for recognition, reference coverage, input, and persistence.

Scripts are scoped and loaded with `defer` in dependency order. Classic scripts
and static data intentionally support opening `index.html` directly with `file://`;
there are no module imports, runtime fetches, external fonts, or installation requirements.

## Handwriting sources

The overlay and direction hints use original KanjiVG stroke paths, including native small
and voiced glyphs. AnimCJK supplies a second regular-script rendering. Klee One
supplies a pen-style typeface rendering. These styles are identified separately;
the Klee One examples are not presented as a stroke-order authority.

All 164 individual glyphs required by the 230 practice items exist in every source.
Combined kana translate the small glyph without shrinking it a second time.
Each complete guide and reference is centered using its actual SVG bounds;
proportions and the relative size of small kana are preserved.
See [THIRD_PARTY.md](THIRD_PARTY.md) for exact revisions and licenses.

## Touch input

The board uses Pointer Events with pointer capture, coalesced samples when
available, and one display update per animation frame. Ink is a filled,
variable-width outline from **Perfect Freehand 1.2.3**, bundled locally under MIT.
A slightly thicker body and short tapered finish give it a brush-pen feel.

Real pen/touch pressure controls thickness when supplied by the device. For
hardware reporting fixed pressure, timestamp-based speed provides a smooth
fallback: slower movement is a little thicker, faster movement thinner. Pressure
changes are filtered gently; smoothing affects the display only. Initial-direction
hints still use the raw coordinates. Release pressure does not abruptly collapse
the entire stroke, and the live tip follows the pointer without prediction.

Additional fingers are ignored. Cancellation, viewport changes and lost capture
discard only the unfinished gesture. Browser scrolling remains available outside
the board, and mobile controls have large touch targets.

Precedents and platform documentation:
[Perfect Freehand](https://github.com/steveruizok/perfect-freehand),
[PointerEvent pressure](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pressure),
[coalesced pointer events](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getCoalescedEvents),
and [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame).

To regenerate the vendored renderer from its pinned, SHA-512-verified npm release:

```sh
python3 scripts/vendor-freehand.py
```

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
