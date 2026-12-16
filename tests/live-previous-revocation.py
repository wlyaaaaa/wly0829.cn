"""Reopen with a revoked pairing in a fresh Chrome context. All URLs are mocked."""
import asyncio
from datetime import datetime, timezone
from pathlib import Path

from playwright.async_api import async_playwright


async def check():
    source = Path(__file__).resolve().parents[1] / 'site-v2/live/_lib/live-client.js'
    released = asyncio.Event()
    released.set()
    revoked = False
    html = """<!doctype html><meta charset="utf-8"><main></main><script>
      localStorage.setItem('wly-cockpit-device', 'a'.repeat(43));
      window.renders = [];
    </script><script src="/client.js"></script><script>
      Live.watch('computer/storage', null, {data(d) {
        document.querySelector('main').textContent = d?.value || '';
        if (d) renders.push(d.value);
      }});
      window.countRows = async () => {
        const db = await new Promise(ok => {
          const r = indexedDB.open('wly-live-readings');
          r.onsuccess = () => ok(r.result);
        });
        return new Promise(ok => {
          const r = db.transaction('pages').objectStore('pages').count();
          r.onsuccess = () => { db.close(); ok(r.result); };
        });
      };
    </script>"""

    async def reply(route):
        url = route.request.url
        if route.request.is_navigation_request():
            return await route.fulfill(content_type='text/html; charset=utf-8', body=html)
        if url.endswith('/client.js'):
            return await route.fulfill(content_type='text/javascript; charset=utf-8', path=source)
        if '/__live/' not in url:
            return await route.fulfill(status=404, json={})
        await released.wait()
        now = datetime.now(timezone.utc).isoformat()
        viewer = dict(kind='public', device='invalid') if revoked else dict(kind='owner', device='ok')
        await route.fulfill(json=dict(seq=1, rev='one', q='ok', viewer=viewer, at=now, now=now,
                                      refresh_seconds=300, data=dict(value='public' if revoked else 'saved')))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel='chrome', headless=True)
        try:
            page = await browser.new_page()
            page.on("pageerror", lambda error: print(str(error), flush=True))
            page.set_default_timeout(9000)
            await page.route('**/*', reply)
            await page.goto('http://127.0.0.1:18321/live/storage/')
            await page.wait_for_function("async () => renders.includes('saved') && await countRows() === 1")
            released.clear()
            revoked = True
            await page.reload(wait_until='domcontentloaded')
            await page.wait_for_function("() => Live.previousAt() && renders.includes('saved')")
            assert not await page.evaluate('Live.canOwnerAct()')
            released.set()
            await page.wait_for_function("async () => !Live.previousAt() && !document.querySelector('main').textContent.includes('saved') && await countRows() === 0")
            assert await page.evaluate("renders.filter(v => v === 'saved').length") == 1
            print('revoked: one preview, cleared screen and storage')
        finally:
            released.set()
            await browser.close()


if __name__ == '__main__':
    asyncio.run(check())
