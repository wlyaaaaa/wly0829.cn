import unittest
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1] / 'site-v2/trial/first-projects/网站示意'


class ReadingHistory(unittest.TestCase):
    def test_back_closes_one_drawer_after_paging(self):
        def local(route):
            url = urlsplit(route.request.url)
            rel = unquote(url.path).lstrip('/')
            path = (WEB / ('公用/' if rel.startswith('motion/') else '') / rel).resolve()
            if url.hostname == '127.0.0.1' and path.is_relative_to(WEB) and path.is_file():
                route.fulfill(path=path)
            else:
                route.abort()

        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome')
            page = browser.new_page()
            try:
                page.route('**/*', local)
                url = 'http://127.0.0.1/wly0829-cn/project.html'
                page.goto(url)
                page.locator('.more').first.click()
                page.locator('.pagination button').last.click()
                second = page.locator('.picture').nth(1)
                page.go_back()
                page.wait_for_selector('#details', state='hidden')
                self.assertEqual(page.url, url)
                self.assertTrue(page.evaluate('scrollY > 0'))
                page.go_forward()
                page.wait_for_selector('#details[open]')
                self.assertEqual(page.get_attribute('body', 'data-active-picture'), second.get_attribute('id'))
                page.keyboard.press('Escape')
                page.wait_for_selector('#details', state='hidden')
                self.assertIsNone(page.evaluate('history.state?.projectDetail'))
            finally:
                page.close()
                self.assertFalse(browser.contexts)
                browser.close()
