# Kana Draw

Open **index.html** in a browser. No installation, build step, server, or internet
connection is needed. Keep the HTML, CSS, JavaScript, and license folders together.

Choose Hiragana, Katakana, or Both. **Voiced**, **Combinations**, and **One per kana**
are enabled by default, giving 46 prompts per script with one form per base family.
Options can select 26 voiced forms, 33 standard yōon combinations, and 10 small
kana alongside the 46 basics. Small kana are off by default. Voiced combinations
require both Voiced and Combinations to be selected. Saved choices take precedence
over defaults; **Basics only** switches to practicing just the basic kana.

- **Basics first** practices all selected forms, with the basic set first.
- **One per kana** visits each base family once per round, randomly choosing
  a basic or enabled variant. You get ka or ga, never both; ki, gi, kya, etc.
  also share one family. Basic forms are favored. Rounds have 46 prompts per script.

Draw freely, then press **Check** whenever you want to compare—even after the
first stroke. It reveals the numbered guide and handwriting references and changes
the main button to **Next**. “Count and directions look OK” requires the
expected stroke count, roughly matching starting and ending directions for
each stroke in order, and no clearly reversed stroke-start positions. A mismatch
or unclear mark gets a suggestion without approval. Wrong counts, directions or
relative positions appear in bold with an exclamation icon; Next remains available.
Direction checks allow an 85-degree difference and average movement over longer
segments: the first 30%, and 65–95% of each stroke. Skipping the final 5% reduces
the influence of small finishing hooks. Event spacing and drawing speed do not
affect these arc-length windows.

Position checks only compare pairs of starts that are clearly separated in the
guide: at least 25% of the figure's extent along that axis. A warning requires
a clear reversal of at least 18% in the drawing. Each axis extent is floored at
half the larger dimension, so thin glyphs do not make small differences overly
important. Nearby or level starts remain flexible. Whole-figure position and
scale, middle curves, and the final shape are yours to judge.
Every review allows Next; there are no scores or saved
attempts. **Skip** is available before checking. Drawing, Undo, and Clear remain
available after reviewing.

**Show hint** can reveal the guide anytime. Every new kana starts with hints
hidden, including after a reload or a change of practice options. Hints revealed
manually or by Check apply only to the current kana. Only practice preferences
are stored locally, never hints, drawings or review results.
Shortcuts: **H** hint, **U** undo, **C** clear, **N** next,
**K** check / next.

## Files

- `index.html`: page structure and accessible controls.
- `styles.css`: responsive layout and light/dark themes.
- `js/app.js`: practice state, preferences, and UI updates.
- `js/practice.js`: basic/optional form selection and one-per-family rounds.
- `js/drawing.js`: pointer lifecycle, pressure/timing samples, and brush rendering.
- `js/vendor/perfect-freehand.js`: locally bundled MIT-licensed stroke outlines.
- `js/kana.js`: kana inventory, template composition, and reference rendering.
- `js/stroke-matcher.js`: lenient stroke-count and endpoint-direction checks, independent of the UI.
- `js/*-data.js`: bundled drawings from three published sources.
- `scripts/build-handwriting.py`: reproducible data extraction from pinned revisions.
- `scripts/release.py`: release version and content fingerprints for cached assets.
- `licenses/` and `THIRD_PARTY.md`: source credits, transformations, and licenses.
- `LICENSE`: PolyForm Noncommercial 1.0.0 for the original application code.
- `tests/`: browser checks for recognition, reference coverage, input, and persistence.

Scripts are scoped and loaded with `defer` in dependency order. Classic scripts
and static data intentionally support opening `index.html` directly with `file://`;
there are no module imports, runtime fetches, external fonts, or installation requirements.

## Version and license

The release version beneath About is set by the running app after initialization.
CSS and JavaScript URLs include content fingerprints so a refreshed page loads
the matching files, including on GitHub Pages. This prevents old code mixing
with newer HTML and breaking Next or hiding warning emphasis.

After editing application assets, prepare a release with:

```sh
python3 scripts/release.py 1.0.13
python3 scripts/release.py --check
```

Choose a new version for subsequent releases. The command updates the app's
version, the HTML release marker and reload link, and every bundled script and
stylesheet fingerprint. With no version argument it refreshes fingerprints for
the current release. Browser checks reject stale fingerprints.

Commit the resulting files to `main` for the existing GitHub Pages deployment;
no hosting configuration or build step is needed. After publication, reload the
page. If the phone still shows an old version, open the site with `?v=1.0.13`
(use the new release number next time). **Reload app** beneath About provides
the same link. Refreshing does not remove saved practice options.

Original application code is licensed under [PolyForm Noncommercial 1.0.0](LICENSE),
© 2026 Gaspar LUKACS. It permits use, modification, and sharing for noncommercial
purposes and the personal and institutional uses specified in the license.
Commercial uses outside those permitted purposes require a separate license from
the copyright holder. The full license governs; its
[official text](https://polyformproject.org/licenses/noncommercial/1.0.0.txt)
is included unchanged, alongside the author's required notice.

This is source-available software. The commercial-use restriction means it does
not meet the [Open Source Definition](https://opensource.org/osd).
The change applies from version 1.0.5; any copies previously distributed under MIT
retain their original permissions.

Bundled third-party code, handwriting assets, and their license documents are
excluded from the project license and retain their respective licenses;
see [THIRD_PARTY.md](THIRD_PARTY.md).

## Handwriting sources

The overlay and direction hints use original KanjiVG stroke paths, including native small
and voiced glyphs. AnimCJK supplies a second regular-script rendering. Klee One
supplies a pen-style typeface rendering. These styles are identified separately;
the Klee One examples are not presented as a stroke-order authority.

All 164 individual glyphs required by the 230 practice items exist in every source.
Combinations use two equal writing squares. The first kana is centered; the
second is about half the size of its full-size counterpart and sits in the
lower-left quarter of its own square, following the horizontal handwriting
examples in [Yokohama’s teaching workbook, page 4](https://www.city.yokohama.lg.jp/kosodate-kyoiku/kyoiku/sesaku/nihongo/rensyocho.files/0047_20230424.pdf#page=4).
The exact size is a practical display choice, not a prescribed handwriting ratio:
native small glyphs are scaled by another 0.65, preserving each source’s shapes
and proportions. Overlay paths, numbered starts, comparison points, and both
reference styles share this layout. Standalone glyphs retain their native size
and are centered using their actual SVG bounds.
See [THIRD_PARTY.md](THIRD_PARTY.md) for exact revisions and licenses.

## Touch input

The board uses Pointer Events with pointer capture, coalesced samples when
available, and one display update per animation frame. Ink is a filled,
variable-width outline from **Perfect Freehand 1.2.3**, bundled locally under MIT.
A thin body and short tapered finish give it a light brush-pen feel. Body width is
about 2 SVG units by default and stays below 3 even with firm pressure.

Real pen/touch pressure controls thickness when supplied by the device. Constant
finger pressure of 0, 0.5 or 1 is treated as uninformative: Android can report 1
when pressure sensing is unavailable. Finger input then uses changes in contact
diameter (`sqrt(width * height)`) relative to the initial contact, allowing 32 ms
for the fingertip to settle. This is a bounded approximation, not a force sensor;
absolute finger size does not determine line width. If neither signal is useful,
drawing speed produces only a slight variation. No phone-specific settings are needed.
The contact response is deliberately sensitive to modest changes: after settling,
10% more contact diameter gives about 14% more line width, and 20% gives about
27%. Releasing contact narrows the line again; even large changes stay below
3 SVG units. Actual response depends on the contact information the phone supplies.

Pressure changes are smoothed over time and affect only new ink. Coalesced samples
retain force, contact geometry and timestamps, including stationary pressure
changes. The processed dispatch event is not added twice. Release preserves the
last active pressure and contact size. Smoothing affects the display only;
direction checks still use the raw coordinates, and the live tip follows
the pointer without prediction.

Additional fingers are ignored. Cancellation, viewport changes and lost capture
discard only the unfinished gesture. Browser scrolling remains available outside
the board, and mobile controls have large touch targets.

Precedents and platform documentation:
[Perfect Freehand](https://github.com/steveruizok/perfect-freehand),
[PointerEvent pressure](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pressure),
[Android touch-device pressure](https://source.android.com/docs/core/interaction/input/touch-devices#pressure-field),
[Pointer Events contact geometry and coalescing](https://www.w3.org/TR/pointerevents3/),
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
python3 tests/cache-browser.py
```

The runner starts an isolated temporary browser profile, opens the app directly
from disk with networking disabled, checks all 230 practice items and three source
datasets, exercises touch input and storage fallbacks, and verifies narrow layouts.
It closes its browser afterward. Set `KANA_SCREENSHOTS` to a directory to save
desktop, phone, combined-kana, and dark-mode screenshots during the run.
The cache runner uses a local HTTP server under `/kana_draw/` to verify that
obsolete cached files cannot override the fingerprinted assets, matching files
can still be cached, and native touch taps advance after review.
