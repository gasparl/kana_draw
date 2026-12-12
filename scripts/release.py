#!/usr/bin/env python3
"""Stamp a release and fingerprint assets for static hosting and file:// use."""

import argparse
import hashlib
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
APP_VERSION = re.compile(r"(const VERSION = ')([^']+)(';)")
PAGE_VERSION = re.compile(r'(<html\b[^>]*\bdata-version=")[^"]+(")')
RELOAD_URL = re.compile(r'(<a id="reloadApp" href=")\?v=[^"]+(")')
ASSET_URL = re.compile(r'((?:src|href)=")((?:js/[^"?]+\.js|styles\.css))(?:\?[^"]*)?(")')


def prepare(version=None):
    app_path, page_path = ROOT / 'js/app.js', ROOT / 'index.html'
    original_app = app_path.read_text(encoding='utf-8')
    original_page = page_path.read_text(encoding='utf-8')
    match = APP_VERSION.search(original_app)
    if not match:
        raise ValueError('js/app.js must declare its release VERSION.')
    version = version or match[2]
    if not re.fullmatch(r'\d+\.\d+\.\d+', version):
        raise ValueError('Use a version such as 1.0.12.')
    app = APP_VERSION.sub(lambda m: m[1] + version + m[3], original_app)

    def fingerprint(match):
        path = ROOT / match[2]
        content = app.encode('utf-8') if path == app_path else path.read_bytes()
        digest = hashlib.sha256(content).hexdigest()[:12]
        return f'{match[1]}{match[2]}?v={digest}{match[3]}'

    page, version_count = PAGE_VERSION.subn(lambda m: m[1] + version + m[2], original_page)
    page, reload_count = RELOAD_URL.subn(lambda m: m[1] + '?v=' + version + m[2], page)
    if version_count != 1 or reload_count != 1:
        raise ValueError('index.html must contain one release marker and reload link.')
    page = ASSET_URL.sub(fingerprint, page)
    return version, [(app_path, original_app, app), (page_path, original_page, page)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('version', nargs='?', help='New x.y.z version; omit to refresh asset fingerprints only.')
    parser.add_argument('--check', action='store_true', help='Verify release markers and fingerprints without changing files.')
    args = parser.parse_args()
    try:
        version, files = prepare(args.version)
        stale = [str(path.relative_to(ROOT)) for path, before, after in files if before != after]
        if args.check:
            if stale:
                parser.exit(1, 'Stale release assets: ' + ', '.join(stale) + '. Run python3 scripts/release.py.\n')
        else:
            for path, before, after in files:
                if before != after:
                    path.write_text(after, encoding='utf-8')
        print(f'Release {version}: asset fingerprints {"verified" if args.check else "updated"}.')
    except (ValueError, OSError) as error:
        parser.exit(1, f'{error}\n')


if __name__ == '__main__':
    main()
