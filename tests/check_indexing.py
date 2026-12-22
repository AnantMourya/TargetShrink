"""Run after a clean npm run build. Only inspect parsed markup, never script payloads."""
import json
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
SITE = "https://www.targetcompress.in"


class Page(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.ids = set()
        self.links = []
        self.canonical = []
        self.directives = []
        self.feed(file.read_text(encoding="utf8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "link" and "canonical" in a.get("rel", "").lower().split():
            self.canonical.append(a.get("href"))
        if tag == "meta" and a.get("name", "").lower() in ("robots", "googlebot"):
            self.directives.extend(a.get("content", "").lower().replace(",", " ").split())
        for attr in ("href", "src", "action", "formaction"):
            if attr in a:
                self.links.append((tag, a[attr]))


class Indexing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = {}
        for file in DIST.rglob("index.html"):
            route = "/" + "/".join(file.parent.relative_to(DIST).parts)
            cls.pages[route] = Page(file)
        cls.redirects = json.loads((ROOT / "vercel.json").read_text())["redirects"]

    def test_sitemap_and_crawlability(self):
        xml = ElementTree.parse(DIST / "sitemap.xml")
        urls = [loc.text for loc in xml.findall("{*}url/{*}loc")]
        self.assertCountEqual(urls, [SITE + route for route in self.pages])
        robots = RobotFileParser()
        robots.parse((DIST / "robots.txt").read_text().splitlines())
        self.assertIn(SITE + "/sitemap.xml", robots.site_maps() or [])
        for route, page in self.pages.items():
            with self.subTest(route=route):
                self.assertEqual(page.canonical, [SITE + route])
                self.assertFalse({"none", "noindex"} & set(page.directives))
                self.assertTrue(robots.can_fetch("Googlebot", SITE + route))

    def test_links_and_reachability(self):
        edges = {route: set() for route in self.pages}
        for route, page in self.pages.items():
            for tag, value in page.links:
                url = urlsplit(urljoin(SITE + route, value))
                if url.hostname not in ("www.targetcompress.in", "targetcompress.in"):
                    continue
                path = unquote(url.path) or "/"
                if path in self.pages:
                    if tag in ("a", "area"):
                        edges[route].add(path)
                        if url.fragment:
                            self.assertIn(unquote(url.fragment), self.pages[path].ids, (route, value))
                elif tag == "script" and path in (
                    "/_vercel/insights/script.js", "/_vercel/speed-insights/script.js"
                ):
                    continue  # Served by the hosting platform.
                else:
                    self.assertTrue((DIST / path.lstrip("/")).is_file(), (route, tag, value))
        visited = set()
        pending = {"/"}
        while pending:
            route = pending.pop()
            visited.add(route)
            pending.update(edges[route] - visited)
        self.assertEqual(set(self.pages) - visited, set())

    def test_redirect_targets(self):
        for rule in self.redirects:
            if rule["source"] == "/:path*/index.html":
                self.assertEqual(rule["destination"], "/:path*")
                continue
            self.assertNotIn(rule["source"], self.pages)
            self.assertIn(rule["destination"], self.pages)

    def test_reported_referrers(self):
        for route in ("/compress-image-to-500kb", "/guides/image-size-vs-file-size"):
            for tag, value in self.pages[route].links:
                path = unquote(urlsplit(urljoin(SITE + route, value)).path)
                self.assertNotIn(path.lower().rstrip("/"), {"/lazq", "/wqk"}, (route, tag, value))


if __name__ == "__main__":
    unittest.main()
