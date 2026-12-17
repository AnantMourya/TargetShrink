# TargetCompress

[TargetCompress](https://www.targetcompress.in/) provides 16 browser-based tools for images, video, and documents. Files are processed locally. The online pages also load advertising and analytics scripts.

## Build and preview

Use Node.js 24 with npm and Python 3 for the local preview.

    npm ci
    npm run build
    python server.py

Open [localhost on port 8080](http://localhost:8080). Run the build again after editing source files. The preview serves the generated files from `dist/`. Vercel handles redirects in `vercel.json`.

## Editing the site

- `build.mjs` generates the page layouts, navigation, structured data, sitemap, and offline asset list.
- `content.mjs` contains tool descriptions and guides. Check the links and canonical URLs when adding a page.
- `static/` contains the processing code, browser libraries, styles, icons, verification files, and sample downloads.
- `worker.js` and `static/offline.js` implement optional offline access. Use the footer to save the tools, optionally including the video encoder. Save again to refresh the offline copy.
- `extension/` contains the separate Chrome extension source.

## Release checks

Test at mobile and desktop widths. Verify the dimensions and byte counts of exported photos and signatures. Try a batch with duplicate names and a damaged file. Check the warning for scanned PDFs without extractable text. Test video cropping with a landscape clip. After saving the tools, disconnect and try a new export.
