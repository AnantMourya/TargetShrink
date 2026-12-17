"""Local preview for the static TargetCompress build."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import sys


class PreviewHandler(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{
        ".wasm": "application/wasm",
        ".js": "application/javascript",
        ".webmanifest": "application/manifest+json",
    })

    def translate_path(self, path):
        file = Path(super().translate_path(path))
        index = file / "index.html"
        return str(index if index.is_file() else file)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    from functools import partial
    dist = Path(__file__).resolve().parent / "dist"
    if not (dist / "index.html").is_file():
        sys.exit("Run npm run build before starting the preview.")
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    handler = partial(PreviewHandler, directory=str(dist))
    with ThreadingHTTPServer(("localhost", port), handler) as httpd:
        print(f"TargetCompress preview running at http://localhost:{port}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
