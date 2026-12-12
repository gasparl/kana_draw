#!/usr/bin/env python3
"""Real-browser checks. Requires Chrome/Chromium and Python package websockets."""

import asyncio
import base64
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request

import websockets

ROOT = Path(__file__).resolve().parents[1]


async def run(browser):
    with tempfile.TemporaryDirectory(prefix='kana-browser-', ignore_cleanup_errors=True) as profile:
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
                remote_requests = []

                async def cdp(method, params=None):
                    nonlocal request_id
                    request_id += 1
                    current_id = request_id
                    await socket.send(json.dumps({'id': current_id, 'method': method, 'params': params or {}}))
                    while True:
                        message = json.loads(await asyncio.wait_for(socket.recv(), 60))
                        if message.get('method') == 'Runtime.exceptionThrown':
                            errors.append(message['params']['exceptionDetails'])
                        if message.get('method') == 'Network.requestWillBeSent':
                            url = message['params']['request']['url']
                            if url.startswith(('http:', 'https:')):
                                remote_requests.append(url)
                        if message.get('id') == current_id:
                            if 'error' in message:
                                raise RuntimeError(message['error'])
                            return message.get('result', {})

                async def evaluate(expression):
                    result = await cdp('Runtime.evaluate', {'expression': expression, 'returnByValue': True, 'awaitPromise': True})
                    if 'exceptionDetails' in result:
                        raise RuntimeError(json.dumps(result['exceptionDetails']))
                    return result.get('result', {}).get('value')

                async def load():
                    await cdp('Page.navigate', {'url': (ROOT / 'index.html').as_uri()})
                    for _ in range(100):
                        if await evaluate("document.readyState === 'complete' && !!document.querySelector('#board')?.dataset.kana"):
                            return
                        await asyncio.sleep(.05)
                    raise RuntimeError('The practice page did not initialize.')

                async def screenshot(name):
                    directory = os.environ.get('KANA_SCREENSHOTS')
                    if directory:
                        await asyncio.sleep(.2)
                        result = await cdp('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': True})
                        destination = Path(directory) / f'{name}.png'
                        destination.parent.mkdir(parents=True, exist_ok=True)
                        destination.write_bytes(base64.b64decode(result['data']))

                async def tap(selector):
                    # Trusted touch exercises hit testing and pointer capture release;
                    # element.click() bypasses both and can hide phone regressions.
                    await evaluate(f"document.querySelector({json.dumps(selector)}).scrollIntoView({{block:'center'}})")
                    await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
                    point = await evaluate(f"(() => {{const r=document.querySelector({json.dumps(selector)}).getBoundingClientRect();return {{x:r.left+r.width/2,y:r.top+r.height/2}};}})()")
                    assert await evaluate(f"document.elementFromPoint({point['x']},{point['y']})?.closest('button')===document.querySelector({json.dumps(selector)})"), ('Touch target is covered', selector)
                    await evaluate(f"""window.__kanaNativeTap = new Promise(resolve => {{
                      const button=document.querySelector({json.dumps(selector)});
                      const timeout=setTimeout(() => {{button.removeEventListener('click', clicked);resolve(false);}}, 1000);
                      function clicked(event) {{clearTimeout(timeout);resolve(event.isTrusted);}}
                      button.addEventListener('click', clicked, {{once:true}});
                    }}); undefined""")
                    await cdp('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{**point, 'id': 2}]})
                    await cdp('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    assert await evaluate('window.__kanaNativeTap'), ('Trusted touch did not click its target', selector)
                    await evaluate('delete window.__kanaNativeTap')
                    await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')

                async def choose_kana(kana_id):
                    # Start one complete round: seeking from an arbitrary position
                    # can miss a glyph when the following round reshuffles.
                    await evaluate(f"""(() => {{
                      const id={json.dumps(kana_id)};
                      document.querySelector(`[data-script="${{id[0]}}"]`).click();
                      document.querySelector('#basicsOnly').click();
                      for (const input of document.querySelectorAll('[name=forms]')) if (!input.checked) input.click();
                      const total=Number(document.querySelector('#question').textContent.match(/[0-9]+/g)[1]);
                      const board=document.querySelector('#board');
                      for (let i=0;board.dataset.kana!==id && i<total;i++) document.querySelector('#next').click();
                      if (board.dataset.kana!==id) throw new Error(`Could not select ${{id}} for the browser fixture`);
                    }})()""")

                await cdp('Runtime.enable')
                await cdp('Page.enable')
                await cdp('Network.enable')
                await cdp('Network.emulateNetworkConditions', {'offline': True, 'latency': 0, 'downloadThroughput': 0, 'uploadThroughput': 0})
                await cdp('Emulation.setDeviceMetricsOverride', {'width': 1280, 'height': 1000, 'deviceScaleFactor': 1, 'mobile': False})
                await load()
                result = await evaluate((ROOT / 'tests/browser-checks.js').read_text())
                print('Practice checks:', json.dumps(result), flush=True)
                result = await evaluate((ROOT / 'tests/direction-checks.js').read_text())
                print('Stroke count and direction checks:', json.dumps(result), flush=True)
                result = await evaluate((ROOT / 'tests/brush-checks.js').read_text())
                print('Brush ink checks:', json.dumps(result), flush=True)
                result = await evaluate((ROOT / 'tests/touch-checks.js').read_text())
                print('Touch drawing checks:', json.dumps(result), flush=True)

                # Check source examples and light/dark layouts at narrow viewport widths.
                await choose_kana('h-き')
                await evaluate("if(document.querySelector('#hint').getAttribute('aria-pressed')!=='true') document.querySelector('#hint').click();")
                for width, height, mobile in [(1280, 1000, False), (390, 844, True), (320, 740, True)]:
                    await cdp('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': mobile})
                    await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
                    dimensions = await evaluate("({ viewport: innerWidth, content: document.documentElement.scrollWidth, hintEnabled: !document.querySelector('#hint').disabled })")
                    assert dimensions['content'] <= dimensions['viewport'], dimensions
                    assert dimensions['hintEnabled']
                    targets = await evaluate("[...document.querySelectorAll('#scriptChoices button, #hint, .actions button')].filter(button => !button.hidden).map(button => ({id:button.id || button.textContent, width:button.getBoundingClientRect().width, height:button.getBoundingClientRect().height}))")
                    assert all(button['width'] >= 44 and button['height'] >= 44 for button in targets), targets
                    print('Layout:', width, dimensions, flush=True)
                    await screenshot(f'kana-{width}')
                await choose_kana('h-きゃ')
                await evaluate("if(document.querySelector('#hint').getAttribute('aria-pressed')!=='true') document.querySelector('#hint').click();")
                assert await evaluate('document.documentElement.scrollWidth <= innerWidth')
                await screenshot('kana-combination')
                await cdp('Emulation.setEmulatedMedia', {'features': [{'name': 'prefers-color-scheme', 'value': 'dark'}]})
                await screenshot('kana-dark')

                # Use trusted native touch input, beyond the synthetic events above.
                await cdp('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 1})
                for width, height in [(390, 844), (320, 740)]:
                    await cdp('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 2, 'mobile': True})
                    await choose_kana('h-く')
                    await evaluate("document.querySelector('#board').scrollIntoView({block:'center'})")
                    await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
                    points = await evaluate("(() => { const board=document.querySelector('#board'); const item=KanaDraw.kana.ALL.find(item=>item.id===board.dataset.kana); return KanaDraw.kana.getTemplate(item).strokes[0].points.map(point=>{const p=new DOMPoint(point.x,point.y).matrixTransform(board.getScreenCTM());return {x:p.x,y:p.y};}); })()")
                    await evaluate("window.touchSamples=[]; window.recordTouch=e=>touchSamples.push({pressure:e.pressure,width:e.width,height:e.height}); document.querySelector('#board').addEventListener('pointermove',recordTouch);")
                    for i, point in enumerate(points):
                        # Android-style fixed pressure with a changing finger contact.
                        radius = 4 + 3 * math.sin(math.pi * i / (len(points) - 1))
                        await cdp('Input.dispatchTouchEvent', {'type': 'touchStart' if i == 0 else 'touchMove', 'touchPoints': [{**point, 'id': 1, 'radiusX': radius, 'radiusY': radius, 'force': 1}]})
                    await cdp('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    assert await evaluate("touchSamples.length>1 && touchSamples.every(p=>p.pressure===1) && Math.max(...touchSamples.map(p=>p.width))-Math.min(...touchSamples.map(p=>p.width))>1"), 'Native touch must exercise fixed pressure and variable contact geometry'
                    await evaluate("document.querySelector('#board').removeEventListener('pointermove',recordTouch); delete window.recordTouch; delete window.touchSamples;")
                    assert await evaluate("!document.querySelector('#check').disabled && document.querySelector('#check').textContent==='Check'"), 'Touch drawing must wait for Check'
                    await tap('#check')
                    assert await evaluate("document.querySelector('#feedback').textContent.startsWith('Count and directions look OK.')"), ('Native touch drawing failed', await evaluate("({kana:document.querySelector('#board').dataset.kana,feedback:document.querySelector('#feedback').textContent,action:document.querySelector('#check').textContent})"))
                    assert await evaluate("(() => {const button=document.querySelector('#check'), box=button.getBoundingClientRect();return button.textContent==='Next' && !button.disabled && box.width>=44 && box.height>=44;})()"), 'Next must remain a large touch target after review'
                    await screenshot(f'kana-brush-review-{width}')
                    for selector in ['#check', '#next']:
                        before = await evaluate("document.querySelector('#question').textContent.match(/[0-9]+/g).map(Number)")
                        await tap(selector)
                        after = await evaluate("document.querySelector('#question').textContent.match(/[0-9]+/g).map(Number)")
                        assert after == [before[0] % before[1] + 1, before[1]], ('Touch navigation did not advance exactly once', selector, before, after)
                        assert await evaluate("document.querySelector('#check').textContent==='Check' && document.querySelector('#check').disabled && !document.querySelector('#next').hidden && !document.querySelector('#userInk').children.length"), 'Next and Skip must reset ink and controls'
                        assert await evaluate("document.querySelector('#hint').getAttribute('aria-pressed')==='false' && !document.querySelector('#guides').children.length && document.querySelector('#handwritingReferences').hidden"), 'Next and Skip must hide the previous answer'
                    print('Native touch drawing, Check, Next and Skip at 2× pixel density:', width, 'passed', flush=True)

                # A pressure-varying pen example for visual review of all strokes.
                await choose_kana('h-き')
                await cdp('Emulation.setEmulatedMedia', {'features': [{'name': 'prefers-color-scheme', 'value': 'light'}]})
                await evaluate("""(() => {
                  const board=document.querySelector('#board');
                  const template=KanaDraw.kana.getTemplate(KanaDraw.kana.ALL.find(item=>item.id===board.dataset.kana));
                  for(const stroke of template.strokes) stroke.points.forEach((point,i,points)=>{
                    const screen=new DOMPoint(point.x,point.y).matrixTransform(board.getScreenCTM());
                    const type=i===0?'pointerdown':i===points.length-1?'pointerup':'pointermove';
                    board.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,isPrimary:true,pointerType:'pen',pointerId:9,button:0,buttons:type==='pointerup'?0:1,pressure:type==='pointerup'?0:.18+.7*Math.sin(Math.PI*i/(points.length-1)),clientX:screen.x,clientY:screen.y}));
                  });
                  document.querySelector('#check').click();window.scrollTo(0,0);
                })()""")
                assert await evaluate("document.querySelector('#check').textContent==='Next'")
                await screenshot('kana-pen-review')

                await evaluate("document.querySelector('[data-script=both]').click(); document.querySelector('[data-order=mixed]').click(); if(document.querySelector('#hint').getAttribute('aria-pressed')!=='true') document.querySelector('#hint').click();")
                await load()
                assert await evaluate("document.querySelector('#question').textContent.endsWith('of 92') && document.querySelectorAll('[name=forms]:checked').length === 3 && document.querySelector('[data-order=mixed]').getAttribute('aria-pressed') === 'true'"), 'Saved script, forms and order not restored'
                hints_hidden = "document.querySelector('#hint').getAttribute('aria-pressed')==='false' && !document.querySelector('#guides').children.length && document.querySelector('#handwritingReferences').hidden"
                assert await evaluate(hints_hidden), 'Reload must hide a previously opened hint'
                await evaluate("localStorage.setItem('kanaDrawOffline.v2', JSON.stringify({...JSON.parse(localStorage.getItem('kanaDrawOffline.v2')),hint:true}))")
                await load()
                assert await evaluate(hints_hidden), 'An old saved hint preference must not reveal the new answer'
                assert await evaluate("Object.keys(JSON.parse(localStorage.getItem('kanaDrawOffline.v2'))).sort().join()==='forms,order,script'"), 'Saving current preferences must remove the old hint preference'
                await evaluate("document.querySelector('#basicsOnly').click()")
                await load()
                assert await evaluate("!document.querySelector('[name=forms]:checked') && document.querySelector('[data-order=basics-first]').getAttribute('aria-pressed') === 'true'"), 'Saved basics-only preferences must override defaults'
                await evaluate("localStorage.removeItem('kanaDrawOffline.v2')")
                await load()
                assert await evaluate("document.querySelector('#question').textContent.endsWith('of 46') && document.querySelector('#promptLabel').textContent.includes('hiragana') && [...document.querySelectorAll('[name=forms]:checked')].map(input=>input.value).join()==='voiced,yoon' && document.querySelector('[data-order=mixed]').getAttribute('aria-pressed')==='true'"), 'Missing preferences must use current defaults'
                fixture = await cdp('Page.addScriptToEvaluateOnNewDocument', {'source': "Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Unavailable', 'SecurityError'); } });"})
                await load()
                assert await evaluate("!document.querySelector('#storageWarning').hidden && !!document.querySelector('#board').dataset.kana"), 'Storage fallback failed'
                assert await evaluate("[...document.querySelectorAll('[name=forms]:checked')].map(input=>input.value).join()==='voiced,yoon' && document.querySelector('[data-order=mixed]').getAttribute('aria-pressed')==='true'"), 'New defaults must also work without storage'
                await cdp('Page.removeScriptToEvaluateOnNewDocument', {'identifier': fixture['identifier']})
                print('Reload, default preferences, unavailable storage: passed', flush=True)
                assert not errors, errors
                assert not remote_requests, remote_requests
                print('Runtime errors: 0. External page requests: 0. Offline file:// loading: passed.', flush=True)
        finally:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == '__main__':
    subprocess.run([sys.executable, str(ROOT / 'scripts/release.py'), '--check'], check=True)
    chrome = os.environ.get('KANA_CHROME') or next((path for name in ['google-chrome', 'chromium', 'chromium-browser'] if (path := shutil.which(name))), None)
    if not chrome:
        raise SystemExit('Install Chrome/Chromium or set KANA_CHROME to its executable.')
    asyncio.run(run(chrome))
