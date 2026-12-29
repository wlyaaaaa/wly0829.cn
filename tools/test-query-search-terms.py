import contextlib
from datetime import date
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import mock_open, patch
spec = importlib.util.spec_from_file_location("search_terms", Path(__file__).with_name("query-search-terms.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
class SearchTermsTests(unittest.TestCase):
    def test_google_pagination_keeps_website_total(self):
        calls, row = [], {"keys": ["网站"], "clicks": 1, "impressions": 3, "position": 2}
        def response(url, data, headers):
            body = json.loads(data); calls.append((body["dimensions"], body["startRow"]))
            return {"rows": [{"clicks": 123, "impressions": 456, "position": 4}] if not body["dimensions"] else [row] * (25000 if body["startRow"] == 0 else 1)}
        with patch.object(m, "google_token", return_value="test"), patch.object(m, "request", side_effect=response):
            result = m.google(date(2026, 10, 1), date(2026, 10, 2), 2, "test")
        self.assertEqual(calls, [([], 0), (["query"], 0), (["query"], 25000)])
        self.assertEqual((result["total"]["clicks"], result["returned_terms"], result["indexed_pages"]), (123, 25001, "Unknown"))
    def test_bing_date_weighting_and_latest_index(self):
        self.assertEqual(m.bing_date("/Date(0-0700)/"), date(1969, 12, 31))
        base = {"Query": "网站", "Clicks": 1, "Date": "2026-10-01", "Impressions": 2, "AvgImpressionPosition": 1}
        records = {"GetQueryStats": [base, {**base, "Impressions": 6, "AvgImpressionPosition": 5}, {**base, "Date": "2026-09-01"}], "GetRankAndTrafficStats": [base], "GetCrawlStats": [{"Date": "2026-10-02", "InIndex": 9}, {"Date": "2026-09-01", "InIndex": 1}]}
        with patch.object(m, "request", side_effect=lambda url: {"d": records[url.split("?")[0].rsplit("/", 1)[1]]}):
            result = m.bing(date(2026, 10, 1), date(2026, 10, 2), 20, "test")
        self.assertEqual((result["terms"][0]["position"], result["indexed_pages"], result["total"]["clicks"]), (4, 9, 1))
    def test_unconfigured_and_error_do_not_expose_credentials(self):
        good = {"property": m.PROPERTY, "indexed_pages": 160, "date": "2026-10-08", "source": m.GOOGLE_INDEX}
        for raw, count in ((json.dumps(good), 160), (json.dumps({**good, "indexed_pages": True}), "Unknown"), (json.dumps({**good, "indexed_pages": -1}), "Unknown"), (json.dumps({**good, "property": "wrong"}), "Unknown"), (json.dumps({**good, "date": "invalid"}), "Unknown"), ("secret-test-marker", "Unknown")):
            output = io.StringIO()
            with patch.dict(os.environ, {} if count == 160 else {"WLY_SEARCH_GOOGLE_JSON": "secret-test-marker"}, clear=True), patch("builtins.open", mock_open(read_data=raw)), patch.object(m.Path, "write_text") as saved, contextlib.redirect_stdout(output):
                self.assertEqual(m.main(["--json", "--end", "2026-10-01", "--google-index-snapshot", "test.json", "--output", "result.json"]), 1)
            self.assertNotIn("secret-test-marker", output.getvalue())
            result = json.loads(output.getvalue())
            self.assertEqual(json.loads(saved.call_args.args[0]), result)
            self.assertEqual((result["Google"]["indexed_pages"], result["Bing"]["status"]), (count, "unconfigured"))

    def run_query(self, args, responses, code=0, env=None):
        output = io.StringIO()
        if env is None:
            env = {"WLY_SEARCH_GOOGLE_JSON": "secret-test-marker"}
        with patch.dict(os.environ, env, clear=True), patch.object(m, "google_token", return_value="secret-test-marker") as token, \
                patch.object(m, "request", side_effect=responses) as request, contextlib.redirect_stdout(output):
            self.assertEqual(m.main(["--json", "--end", "2026-10-28", *args]), code)
        self.assertNotIn("secret-test-marker", output.getvalue())
        self.assertLessEqual(token.call_count, 1)
        return json.loads(output.getvalue()), [(c.args[0], json.loads(c.args[1])) for c in request.call_args_list]

    def test_inspect_relative_and_canonical_conflict(self):
        url = m.SITE + "live/"
        index = dict(verdict="PASS", coverageState="已编入索引", indexingState="INDEXING_ALLOWED",
                     robotsTxtState="ALLOWED", pageFetchState="SUCCESSFUL", googleCanonical=url,
                     userCanonical=url, lastCrawlTime="2026-10-02T10:00:00Z", crawledAs="MOBILE",
                     referringUrls=[m.SITE])
        analytics = {"rows": [{"clicks": 1, "impressions": 3}]}
        out, calls = self.run_query(["--inspect-url", "live/", "--inspect-url", "/other/"], [
            {"inspectionResult": {"indexStatusResult": index}}, analytics,
            {"inspectionResult": {"indexStatusResult": {**index, "userCanonical": m.SITE + "other/"}}}, {}])
        self.assertEqual(calls[0], (m.INSPECT_API, {"inspectionUrl": url, "siteUrl": m.PROPERTY, "languageCode": "zh-CN"}))
        self.assertEqual(calls[1][0], m.GOOGLE_API)
        body = calls[1][1]
        self.assertEqual((body["startDate"], body["endDate"], body["dataState"]), ("2026-10-01", "2026-10-28", "final"))
        self.assertEqual(body["dimensionFilterGroups"], [{"filters": [
            {"dimension": "page", "operator": "equals", "expression": url}]}])
        first, second = out["Google"]["pages"]
        self.assertEqual({k: first[k] for k in index}, index)
        self.assertEqual((first["clicks"], first["impressions"], first["canonical_conflict"]), (1, 3, False))
        self.assertIn("展示较低", first["diagnosis"])
        self.assertTrue(second["canonical_conflict"])
        self.assertIn("规范网址冲突", second["diagnosis"])
        self.assertIsNone(second["impressions"])

    def test_sitemap_limit_deduplicates_and_skips_image_locations(self):
        xml = b'''<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:i="urn:images">
          <url><loc>https://wly0829.cn/</loc><i:image><i:loc>https://images.example/a</i:loc></i:image></url>
          <url><loc>https://wly0829.cn/a</loc></url><url><loc>https://wly0829.cn/b</loc></url></urlset>'''
        missing = {"inspectionResult": {"indexStatusResult": {"verdict": "NEUTRAL"}}}
        failed = {"inspectionResult": {"indexStatusResult": {"pageFetchState": "NOT_FOUND"}}}
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "sitemap.xml"
            path.write_bytes(xml)
            for source in (str(path), m.SITE + "sitemap.xml"):
                with patch.object(m, "urlopen", return_value=io.BytesIO(xml)) as opened:
                    out, calls = self.run_query(["--inspect-url", "/#top", "--inspect-sitemap", source,
                                                 "--max-urls", "2"], [missing, {}, failed, {}])
                self.assertEqual(opened.call_count, int(source.startswith("https:")))
                self.assertEqual(len(calls), 4)
                self.assertEqual(out["Google"]["skipped"], 1)
                pages = out["Google"]["pages"]
                self.assertEqual([p["url"] for p in pages], [m.SITE, m.SITE + "a"])
                self.assertIn("尚未抓取", pages[0]["diagnosis"])
                self.assertIn("抓取失败", pages[1]["diagnosis"])
                self.assertIsNone(pages[1]["canonical_conflict"])

    def test_inspection_errors_do_not_leak_or_discard_other_read(self):
        out, calls = self.run_query(["--inspect-url", "/"], [], code=1, env={})
        self.assertEqual((out["Google"]["status"], calls), ("unconfigured", []))
        error = ValueError("secret-test-marker")
        out, _ = self.run_query(["--inspect-url", "/", "--inspect-url", "/a"], [
            error, {"rows": [{"clicks": 5, "impressions": 80}]},
            {"inspectionResult": {"indexStatusResult": {"verdict": "PASS"}}}, error], code=1)
        self.assertEqual(out["Google"]["status"], "partial_error")
        first, second = out["Google"]["pages"]
        self.assertEqual(first["clicks"], 5)
        self.assertIn("收录查询失败", first["diagnosis"])
        self.assertIn("已收录", second["diagnosis"])
        self.assertIsNone(second["clicks"])

    def test_original_mode_calls_both_sources_without_inspection(self):
        env = {"WLY_SEARCH_GOOGLE_JSON": "test-google", "WLY_SEARCH_BING_KEY": "test-bing"}
        with patch.object(m, "google", return_value={"status": "ok"}) as google, \
                patch.object(m, "bing", return_value={"status": "ok"}) as bing:
            out, calls = self.run_query(["--days", "7", "--limit", "3"], [], env=env)
        for fetch, key in ((google, "test-google"), (bing, "test-bing")):
            fetch.assert_called_once_with(date(2026, 10, 22), date(2026, 10, 28), 3, key)
        self.assertEqual(calls, [])
        self.assertEqual(out["notes"], m.NOTES)
        self.assertEqual(out["Google"], {"status": "ok", "index_url": m.GOOGLE_INDEX})

if __name__ == "__main__": unittest.main()
