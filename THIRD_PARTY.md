# Handwriting sources and licenses

The original application code is covered by [PolyForm Noncommercial 1.0.0](LICENSE).
The bundled third-party code, handwriting assets, and license documents below are
excluded from that license and retain their respective licenses. The project's
noncommercial restriction does not replace or add restrictions to those licenses.

All practice drawings are bundled locally. No source website, font service, or
network connection is required during practice. The app contains 164 individual
glyphs per source, composed into 230 practice items.

## KanjiVG — overlay and stroke comparison

- Project: https://kanjivg.tagaini.net/
- Source: https://github.com/KanjiVG/kanjivg
- Revision: `9b39713b8901dbd8ac7fc69d27935168e3e44553`
- Copyright © 2009–2026 Ulrich Apel and contributors.
- License: Creative Commons Attribution-ShareAlike 3.0 Unported.
- Local license: [CC BY-SA 3.0](licenses/KanjiVG-CC-BY-SA-3.0.html).
- Bundled data: `js/kanjivg-data.js`, under the same license.

The builder extracts original ordered stroke paths from `kanji/<hex-codepoint>.svg`.
The paths are not simplified or redrawn. Stroke-number text and source SVG wrappers
are omitted. Native small and voiced glyphs are retained. The UI composes yōon in
two full writing cells, scales the second glyph uniformly by 0.65, and positions
it in the lower-left quarter of its cell for horizontal handwriting. The first
glyph and standalone glyphs are centered by their actual SVG bounds. The UI draws
its own numbered marker at the transformed beginning of every stroke. Published
path data and glyph proportions remain unchanged.

KanjiVG is the overlay source because it explicitly represents individual strokes,
their direction, and their writing order. This is a practical source selection,
not a claim that one shape is the only acceptable handwriting form.

## AnimCJK — regular-script reference

- Project/source: https://github.com/parsimonhi/animCJK
- Revision: `5bcfadee2ecdea8f87bea22fef6985017b116191`
- Copyright © 2016–2026 FM-SH.
- License chosen for Japanese kana SVGs: GNU Lesser General Public License,
  version 3 or later.
- Local licenses: [LGPL 3.0](licenses/AnimCJK-LGPL-3.0.txt),
  [GPL 3.0](licenses/AnimCJK-GPL-3.0.txt), and
  [upstream licensing notice](licenses/AnimCJK-COPYING.txt).
- Bundled data: `js/animcjk-data.js`, under LGPL-3.0-or-later.

Only Japanese kana files in `svgsJaKana/<decimal-codepoint>.svg` are used. Their
file-level headers permit LGPL 3 or later; this selection does not use Arphic-derived
kanji outlines. The builder retains all filled outline paths and removes animations,
clipping definitions, and animation centerlines. The display scales the native
1024-unit square uniformly to 109 units. It then uses the same cell layout and
additional small-glyph scaling described above for KanjiVG, measured from each
glyph’s actual SVG bounds. The editable path data, builder, exact
revision, and original source locations are supplied so these assets can be replaced
or regenerated independently of the application.

## Klee One Regular — pen-style reference

- Project/source: https://github.com/fontworks-fonts/Klee
- Revision: `8b0532731b63ad8a445ca341d8d7d941079b83ab`
- Font: `fonts/ttf/KleeOne-Regular.ttf`.
- Copyright © 2020 The Klee Project Authors (Fontworks); the full upstream notice is retained in
  [the SIL Open Font License 1.1](licenses/Klee-One-OFL.txt).
- Bundled renderings: `js/klee-data.js`.

The builder renders the required font glyph outlines into SVG paths, converts font
coordinates to SVG coordinates, and rounds coordinates to three decimal places.
The builder preserves glyph proportions and native small-kana size. At display
time, references use the same cell layout and additional small-glyph scaling
described above for KanjiVG, without changing the bundled paths. No font file is loaded
at runtime. The font license and credits accompany the rendered examples.

Klee One is Fontworks' pencil/pen-style typeface. It is included to illustrate
handwriting variation, not as the exercise's stroke-order reference.

## Perfect Freehand — brush ink

- Project/source: https://github.com/steveruizok/perfect-freehand
- Published version: `1.2.3` (npm package `perfect-freehand`).
- Archive: https://registry.npmjs.org/perfect-freehand/-/perfect-freehand-1.2.3.tgz
- SHA-512 integrity: `bHZSfqDHGNlPpgH2yxXgPHlQSPpEbo+qg7li0M78J9vNAi2yjwLeA4x79BEQhX44lEWpCLSFCeRZwpw0niiXPA==`
- Copyright © 2021 Stephen Ruiz Ltd.
- License: [MIT](licenses/Perfect-Freehand-MIT.txt).
- Bundled code: `js/vendor/perfect-freehand.js`.

`scripts/vendor-freehand.py` verifies the archive and wraps the published CommonJS
bundle for classic-script loading. The algorithm is unmodified; its unused source-map
comment is omitted. The app supplies measured or velocity-derived pressure and
renders the resulting outlines as filled SVG paths. No runtime network access or
package installation is needed.
