#!/usr/bin/env python3
"""Check real HTTP caching and phone navigation. Requires Chrome and websockets."""

import asyncio
from functools import partial
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from threading import Thread
import urllib.parse
import urllib.request

import websockets

ROOT = Path(__file__).resolve().parents[1]
PREFIX = '/kana_draw/'


class PageAssets(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.urls = []
        self.version = None
        self.feed(source)

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if tag == 'html':
            self.version = attributes.get('data-version')
        if tag == 'script' and attributes.get('src'):
            self.urls.append(attributes['src'])
        if tag == 'link' and attributes.get('rel') == 'stylesheet':
            self.urls.append(attributes['href'])


async def run(browser):
    assets = PageAssets((ROOT / 'index.html').read_text())
    assert assets.version, 'HTML must declare the expected runtime version.'
    assert assets.urls, 'No application assets found.'
    for url in assets.urls:
        parsed = urllib.parse.urlsplit(url)
        assert not parsed.scheme and not parsed.netloc and not parsed.path.startswith('/'), url
        assert urllib.parse.parse_qs(parsed.query).get('v'), f'Missing cache version: {url}'
    bare_paths = {urllib.parse.urlsplit(url).path for url in assets.urls}
    versioned_paths = {PREFIX + url for url in assets.urls}
    requested = []
    warm_html = '<!doctype html><meta charset="utf-8"><title>Old cached assets</title>'
    for path in sorted(bare_paths):
        warm_html += (f'<link rel="stylesheet" href="{path}">' if path.endswith('.css')
                      else f'<script defer src="{path}"></script>')

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def translate_path(self, path):
            # Serve a project subdirectory, matching GitHub Pages project URLs.
            local = urllib.parse.urlsplit(path).path.removeprefix(PREFIX)
            return super().translate_path('/' + local)

        def end_headers(self):
            suffix = urllib.parse.urlsplit(self.path).path
            cache = 'public, max-age=31536000, immutable' if suffix.endswith(('.js', '.css')) else 'no-cache'
            self.send_header('Cache-Control', cache)
            super().end_headers()

        def do_GET(self):
            requested.append(self.path)
            parsed = urllib.parse.urlsplit(self.path)
            if not parsed.path.startswith(PREFIX):
                self.send_error(404)
                return
            local = parsed.path.removeprefix(PREFIX)
            if local == 'warm-cache.html':
                body, content_type = warm_html, 'text/html; charset=utf-8'
            elif local in bare_paths and not parsed.query:
                # Obsolete assets remain available at the old unversioned URLs.
                # A missing cache version must visibly fail instead of silently
                # receiving current files from this test server.
                if local.endswith('.css'):
                    body, content_type = ':root { --kana-stale-cache: stale; }', 'text/css'
                else:
                    body = f'(window.staleAssets ??= []).push({json.dumps(local)});'
                    content_type = 'text/javascript'
            else:
                super().do_GET()
                return
            data = body.encode()
            self.send_response(200)
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT)))
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    origin = f'http://127.0.0.1:{server.server_port}'
    try:
        with tempfile.TemporaryDirectory(prefix='kana-cache-browser-', ignore_cleanup_errors=True) as profile:
            process = subprocess.Popen([
                browser, '--headless=new', '--disable-gpu', '--no-first-run',
                '--disable-background-networking', '--disable-component-update',
                '--no-default-browser-check', '--remote-debugging-port=0',
                f'--user-data-dir={profile}', 'about:blank'
            ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                port_file = Path(profile) / 'DevToolsActivePort'
                for _ in range(150):
                    if port_file.exists():
                        break
                    if process.poll() is not None:
                        raise RuntimeError('Chrome exited before starting its debugging port.')
                    await asyncio.sleep(.1)
                port = int(port_file.read_text().splitlines()[0])
                targets = json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json/list'))
                target = next(item for item in targets if item['type'] == 'page')
                async with websockets.connect(target['webSocketDebuggerUrl'], max_size=10_000_000) as socket:
                    request_id = 0
                    errors = []
                    external_requests = []

                    async def cdp(method, params=None):
                        nonlocal request_id
                        request_id += 1
                        current_id = request_id
                        await socket.send(json.dumps({'id': current_id, 'method': method, 'params': params or {}}))
                        while True:
                            message = json.loads(await asyncio.wait_for(socket.recv(), 30))
                            if message.get('method') == 'Runtime.exceptionThrown':
                                errors.append(message['params']['exceptionDetails'])
                            if message.get('method') == 'Network.requestWillBeSent':
                                url = message['params']['request']['url']
                                if url.startswith(('http:', 'https:')) and not url.startswith(origin + '/'):
                                    external_requests.append(url)
                            if message.get('id') == current_id:
                                if 'error' in message:
                                    raise RuntimeError(message['error'])
                                return message.get('result', {})

                    async def evaluate(expression):
                        result = await cdp('Runtime.evaluate', {
                            'expression': expression, 'returnByValue': True, 'awaitPromise': True})
                        if 'exceptionDetails' in result:
                            raise RuntimeError(json.dumps(result['exceptionDetails']))
                        return result.get('result', {}).get('value')

                    async def until(expression, failure):
                        for _ in range(100):
                            if await evaluate(expression):
                                return
                            await asyncio.sleep(.03)
                        raise AssertionError(failure)

                    async def load(path):
                        # Navigate away first: this exercises ordinary navigation
                        # with cached subresources, without forced reload semantics.
                        await cdp('Page.navigate', {'url': 'about:blank'})
                        await cdp('Page.navigate', {'url': origin + PREFIX + path})
                        await until("document.readyState === 'complete' && location.pathname.endsWith(" + json.dumps(path) + ')',
                                    'HTTP page did not finish loading.')

                    async def center(selector):
                        return await evaluate("""(async () => {
                            const element = document.querySelector(%s);
                            element.scrollIntoView({block: 'center'});
                            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                            const box = element.getBoundingClientRect();
                            return {x: box.x + box.width / 2, y: box.y + box.height / 2};
                        })()""" % json.dumps(selector))

                    async def tap(selector):
                        point = await center(selector)
                        await cdp('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{**point, 'id': 1}]})
                        await cdp('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})

                    async def check_navigation(rounds):
                        await until("!!document.querySelector('#board')?.dataset.kana", 'Current app did not initialize.')
                        assert await evaluate("document.querySelector('#appVersion').textContent.trim()") == f'Version {assets.version}'
                        assert await evaluate('window.staleAssets === undefined'), 'Cached obsolete JavaScript executed.'
                        assert await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--kana-stale-cache').trim() === ''"), 'Cached obsolete CSS applied.'
                        for _ in range(rounds):
                            before = await evaluate("document.querySelector('#question').textContent")
                            expected = await evaluate("KanaDraw.kana.getTemplate(KanaDraw.kana.ALL.find(item => item.id === document.querySelector('#board').dataset.kana)).strokes.length")
                            await center('#board')
                            points = await evaluate("""(() => {
                                const matrix = document.querySelector('#board').getScreenCTM();
                                return [{x: 25, y: 30}, {x: 45, y: 45}, {x: 65, y: 60}].map(point => {
                                    const screen = new DOMPoint(point.x, point.y).matrixTransform(matrix);
                                    return {x: screen.x, y: screen.y};
                                });
                            })()""")
                            # Always produce an unambiguously wrong count, even
                            # when a random prompt has just one canonical stroke.
                            for _ in range(2 if expected == 1 else 1):
                                for index, point in enumerate(points):
                                    await cdp('Input.dispatchTouchEvent', {
                                        'type': 'touchStart' if index == 0 else 'touchMove',
                                        'touchPoints': [{**point, 'id': 1, 'radiusX': 5, 'radiusY': 5, 'force': 1}]})
                                await cdp('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                            await until("!document.querySelector('#check').disabled", 'Drawing did not enable Check.')
                            await tap('#check')
                            await until("document.querySelector('#check').textContent === 'Next'", 'Check did not offer Next.')
                            assert await evaluate("""(() => {
                                const feedback = document.querySelector('#feedback');
                                const strong = feedback.querySelector('strong');
                                return feedback.classList.contains('warning') && strong &&
                                    Number(getComputedStyle(strong).fontWeight) >= 600 &&
                                    feedback.querySelector('.feedback-icon')?.textContent === '!' &&
                                    !/\\bOK\\b/.test(feedback.textContent);
                            })()"""), 'Wrong stroke count needs a prominent warning.'
                            await tap('#check')
                            await until("document.querySelector('#question').textContent !== " + json.dumps(before), 'Tapping Next did not advance.')
                            assert await evaluate("""document.querySelector('#check').textContent === 'Check' &&
                                document.querySelector('#check').disabled && !document.querySelector('#next').hidden &&
                                document.querySelector('#hint').getAttribute('aria-pressed') === 'false' &&
                                !document.querySelector('#guides').children.length &&
                                document.querySelector('#handwritingReferences').hidden &&
                                !document.querySelector('#userInk').children.length"""), 'Next did not reset the drawing and hints.'
                            before = await evaluate("document.querySelector('#question').textContent")
                            await tap('#next')
                            await until("document.querySelector('#question').textContent !== " + json.dumps(before), 'Tapping Skip did not advance.')

                    await cdp('Runtime.enable')
                    await cdp('Page.enable')
                    await cdp('Network.enable')
                    await cdp('Network.setCacheDisabled', {'cacheDisabled': False})
                    await cdp('Emulation.setDeviceMetricsOverride', {'width': 390, 'height': 844, 'deviceScaleFactor': 2, 'mobile': True})
                    await cdp('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 1})
                    await load('warm-cache.html')
                    assert await evaluate('window.staleAssets.length') == sum(path.endswith('.js') for path in bare_paths)
                    assert await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--kana-stale-cache').trim()") == 'stale'
                    start = len(requested)
                    await load('warm-cache.html')
                    assert not set(requested[start:]) & {PREFIX + path for path in bare_paths}, 'Obsolete assets were not actually cached.'
                    print(f'Warm HTTP cache: {len(bare_paths)} obsolete unversioned assets reused.', flush=True)

                    start = len(requested)
                    await load('index.html')
                    assert versioned_paths <= set(requested[start:]), 'Current HTML did not request every versioned asset.'
                    await check_navigation(4)
                    print('Current release: obsolete cache bypassed; native Check → Next and Skip passed 4 rounds.', flush=True)

                    start = len(requested)
                    await load('index.html')
                    assert not set(requested[start:]) & versioned_paths, 'Matching versioned assets were unnecessarily fetched again.'
                    await check_navigation(2)
                    assert not errors, errors
                    assert not external_requests, external_requests
                    print(f'Cached current release: {len(versioned_paths)} assets reused; 2 more touch rounds passed. Runtime errors: 0.', flush=True)
            finally:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


if __name__ == '__main__':
    chrome = os.environ.get('KANA_CHROME') or next((path for name in ['google-chrome', 'chromium', 'chromium-browser'] if (path := shutil.which(name))), None)
    if not chrome:
        raise SystemExit('Install Chrome/Chromium or set KANA_CHROME to its executable.')
    asyncio.run(run(chrome))
