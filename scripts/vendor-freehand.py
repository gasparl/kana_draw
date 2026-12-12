#!/usr/bin/env python3
"""Bundle the pinned Perfect Freehand release as an offline classic script."""

import base64
import hashlib
import io
from pathlib import Path
import tarfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
VERSION = '1.2.3'
URL = f'https://registry.npmjs.org/perfect-freehand/-/perfect-freehand-{VERSION}.tgz'
INTEGRITY = 'bHZSfqDHGNlPpgH2yxXgPHlQSPpEbo+qg7li0M78J9vNAi2yjwLeA4x79BEQhX44lEWpCLSFCeRZwpw0niiXPA=='

data = urllib.request.urlopen(URL, timeout=30).read()
if hashlib.sha512(data).digest() != base64.b64decode(INTEGRITY):
    raise SystemExit('Perfect Freehand archive integrity check failed.')
with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
    source = archive.extractfile('package/dist/cjs/index.js').read().decode()
    license_text = archive.extractfile('package/LICENSE').read().decode()
source = '\n'.join(line for line in source.splitlines() if not line.startswith('//# sourceMappingURL='))
if 'require(' in source:
    raise SystemExit('Unexpected external dependency in the published bundle.')
wrapper = f'''// Perfect Freehand {VERSION}. Copyright (c) 2021 Stephen Ruiz Ltd.
// MIT license: ../../licenses/Perfect-Freehand-MIT.txt
// Published CommonJS bundle, wrapped for offline classic-script loading.
(() => {{
  const exports = {{}};
  const module = {{ exports }};
{source}
  window.KanaDraw.freehand = module.exports;
}})();
'''
destination = ROOT / 'js/vendor/perfect-freehand.js'
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(wrapper)
(ROOT / 'licenses/Perfect-Freehand-MIT.txt').write_text(license_text)
print(f'Bundled Perfect Freehand {VERSION}: {len(wrapper)} bytes; SHA-512 verified.')
