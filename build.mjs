import { cpSync, readFileSync, mkdirSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { tools, guides, targets } from './content.mjs';

const origin = 'https://www.targetcompress.in';
const paths = [];
cpSync('static', 'dist', { recursive: true });
const font = 'node_modules/@fontsource-variable/dm-sans';
cpSync(font + '/files/dm-sans-latin-standard-normal.woff2', 'dist/dm.woff2');
cpSync(font + '/LICENSE', 'dist/font-license.txt');
cpSync('node_modules/lucide-static/LICENSE', 'dist/icons-license.txt');
const icons = new Set();
function icon(name) {
  icons.add(name);
  return `<svg aria-hidden="true" class="icon"><use href="/icons.svg#${name}"/></svg>`;
}
const link = (path, label) => `<a href="/${path}">${label}</a>`;
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const brand = `<a class="brand" href="/"><img src="/mark.svg" width="34" height="34" alt="">TargetCompress</a>`;
const mainNav = `<header><div class="wrap bar">${brand}
<nav id="nav"><a href="/#tools">All tools</a>${tools
  .slice(0, 3)
  .map((t) => link(t.path, t.group))
  .join('')}<a href="/photo-for-forms">Form photos</a><a href="/#guides">Guides</a></nav>
<button class="round" id="theme" aria-label="Switch theme">${icon('moon')}${icon('sun')}</button>
<button class="round" id="menu" aria-controls="nav" aria-expanded="false" aria-label="Menu">${icon('menu')}</button></div></header>`;
const footer = `<footer><div class="wrap bar">${brand}<div class="links">
<button type="button" id="offlineOpen">${icon('cloud-download')} Offline access</button>
${['About', 'Contact', 'Privacy', 'Terms'].map((s) => link(s.toLowerCase(), s)).join('')}</div></div></footer>
<dialog aria-labelledby="offlineHeading" id="offlineDialog">
<form method="dialog"><button aria-label="Close" class="round">${icon('x')}</button></form>
<h2 id="offlineHeading">Use offline</h2>
<p>Save the tools and guides on this device. Your own files stay out of the offline cache.</p>
<label><input type="checkbox" id="includeVideo">Include the video encoder (32 MB extra)</label>
<p id="offlineStatus" role="status"></p>
<button class="primary" id="offlineSave">Save tools offline</button>
<button id="installApp" hidden>Install app</button>
<button id="offlineRemove" hidden>Remove offline copy</button>
<p id="installTip">To install, use Install app or Add to Home Screen in your browser menu.</p>
</dialog>`;
function page(path, title, description, body, type = 'WebPage') {
  const url = origin + '/' + path;
  paths.push(url);
  const data = {
    '@context': 'https://schema.org',
    '@type': type,
    url,
    name: title,
    description,
    isPartOf: { '@type': 'WebSite', name: 'TargetCompress', url: origin + '/' },
  };
  if (type === 'Article')
    Object.assign(data, {
      headline: title,
      author: { '@type': 'Organization', name: 'TargetCompress', url: origin + '/about' },
    });
  if (type === 'WebApplication')
    Object.assign(data, {
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web browser',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    });
  const full = escape(title + ' | TargetCompress');
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${full}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
<meta name="monetag" content="2e4d38b7a441bb5d7d94bb4c61439973">
<meta name="google-site-verification" content="google870e60fdfac8ba4f">
<meta property="og:title" content="${full}"><meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}"><meta property="og:type" content="${type === 'Article' ? 'article' : 'website'}">
<meta property="og:image" content="${origin}/og-image.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/mark.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#285deb">
<link rel="preload" href="/dm.woff2" as="font" type="font/woff2" crossorigin>
<script>try{document.documentElement.dataset.theme=localStorage.getItem('tc-theme')||'light'}catch{}</script>
<link rel="stylesheet" href="/site.css">
${['photo-for-forms', 'signature-maker'].includes(path) ? '<link rel="stylesheet" href="/photo.css">' : ''}
${path === 'batch-compress' ? '<link rel="stylesheet" href="/batch.css">' : ''}
<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
<script type="module" src="/site.js"></script>
<script type="module" src="/offline.js"></script>
</head><body><a class="skip" href="#main">Skip to content</a>${mainNav}<main id="main">${body}</main>${footer}
<script defer src="/_vercel/insights/script.js"></script>
<script defer src="/_vercel/speed-insights/script.js"></script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4638418753717498" crossorigin="anonymous"></script>
<script src="https://5gvci.com/act/files/tag.min.js?z=12064882" data-cfasync="false" async></script>
<script async data-zone="12064894" src="https://nap5k.com/tag.min.js"></script>
</body></html>`;
  mkdirSync('dist/' + path, { recursive: true });
  writeFileSync('dist/' + path + '/index.html', html);
}
const art = `<span class="art" aria-hidden="true">
<i class="paper"><b>PDF</b></i><i class="film">${icon('play')}</i>
<i class="photo"><em></em></i><i class="spark"></i><i class="spark tiny"></i></span>`;
function hero({ id = 'home', heading, description, size = '' }) {
  const multi = ['images-pdf', 'merge', 'batch'].includes(id);
  let accept = 'application/pdf';
  if (['image', 'resize', 'convert', 'images-pdf', 'photo', 'signature'].includes(id))
    accept = 'image/*';
  if (id === 'batch') accept = 'image/jpeg,image/png,image/webp,application/pdf';
  if (id === 'video') accept = 'video/*,image/gif';
  if (id === 'home') accept = 'image/*,video/*,application/pdf';
  if (id === 'word-pdf') accept = '.docx';
  return `<section class="hero"><div aria-hidden="true" class="sky"><i class="cloud"></i><i class="cloud"></i><i class="cloud"></i><i class="cloud"></i></div>
  <div class="wrap stage"><h1>${heading}</h1><p class="lead">${description}</p>
  <div class="panel" data-tool="${id}" data-size="${size}">
    <input type="file" id="picker" accept="${accept}" ${multi ? 'multiple' : ''} hidden>
    <button type="button" class="drop" id="drop">${art}
    <span class="primary">${icon('upload')} Choose file${multi ? 's' : ''}</span>
    <span class="hint">or drag and drop ${multi ? 'files' : 'a file'} here</span></button>
    <form id="editor" hidden><div class="row"><strong id="action"></strong><button id="reset" type="button">Start over</button></div>
    <div id="selection"></div><div id="options"></div>
    <button class="primary" id="run">Process file</button><button type="button" hidden id="cancel">Cancel</button>
    <progress hidden id="progress" max="100"></progress></form>
    <div id="result" hidden></div><div role="status" id="feedback"></div>
    <noscript>Enable JavaScript to process files in your browser.</noscript>
  </div>
  <div class="secure">${icon('lock-keyhole')} Files stay on your device</div>
  ${id === 'home' ? `<div class="shortcuts">${link('photo-for-forms', icon('scan-face') + ' Form photo')}${link('signature-maker', icon('signature') + ' Signature')}${link('batch-compress', icon('folder-archive') + ' Batch')}</div>` : ''}
  </div></section>`;
}
function cards(items) {
  return `<div class="grid">${items
    .map(
      (
        t,
      ) => `<a class="card" data-group="${t.group}" href="/${t.path}"><span class="tile">${icon(t.icon)}</span>
  <span><strong>${t.name}</strong><small>${t.description}</small></span>${icon('arrow-up-right')}</a>`,
    )
    .join('')}</div>`;
}
function sizeLinks(group, exclude = '') {
  const sets = group ? [group] : Object.keys(targets);
  if (group === 'image') sets.push('signature');
  return sets
    .map((key) => {
      const links = Object.keys(targets[key]).map((size) => {
        const path = 'compress-' + key + '-to-' + size.toLowerCase();
        return path === exclude ? '' : link(path, size.replace(/(KB|MB)/, ' $1'));
      });
      if (!links.some(Boolean)) return '';
      return `<div class="sizes"><strong>${key === 'pdf' ? 'PDF' : key[0].toUpperCase() + key.slice(1)}</strong>${links.join('')}</div>`;
    })
    .join('');
}
function reading(items) {
  if (!items.length) return '';
  return `<section id="guides"><h2>Guides</h2><div class="reading">${items.map(([slug, title]) => link('guides/' + slug, title + icon('arrow-right'))).join('')}</div></section>`;
}
const home = hero({
  heading: 'Compress files <wbr>to <span>any size</span>',
  description: 'Choose a target size for your images, PDFs or videos. Free, right in your browser.',
});
page(
  '',
  'Compress Images, PDFs & Videos to a Target Size',
  'Set a maximum file size in KB or MB. Compress images, PDFs and videos in your browser, resize photos or convert documents for free.',
  home +
    `<div class="wrap sections"><section id="tools"><div class="row"><h2>All tools</h2>
  <div class="tabs">${['All', 'Image', 'PDF', 'Video'].map((group) => `<button aria-pressed="${group === 'All'}">${group}</button>`).join('')}</div></div>
  ${cards(tools)}</section><section><h2>Compress by file size</h2>${sizeLinks()}</section>${reading(guides)}</div>`,
);
function example(path) {
  const sample = {
    'compress-image-to-50kb': 'ridge-50.jpg',
    'tools/image-compressor': 'ridge-50.jpg',
    'compress-pdf-to-100kb': 'ridge-100.pdf',
    'tools/pdf-compressor': 'ridge-100.pdf',
    'compress-pdf-to-200kb': 'ridge-200.pdf',
  }[path];
  if (!sample) return '';
  const isPdf = sample.endsWith('.pdf');
  const original = isPdf ? 'ridge.pdf' : 'ridge.jpg';
  const download = (file, label) => {
    const bytes = statSync('static/examples/' + file).size;
    return `<a download href="/examples/${file}">${icon('download')} ${label} · ${(bytes / 1000).toFixed(1)} KB</a>`;
  };
  return `<section class="example"><img src="/examples/ridge-50.jpg" width="1100" height="630" alt="Illustrated mountain ridges at sunset" loading="lazy"><div>
  <h2>Compare a sample ${isPdf ? 'PDF' : 'JPG'}</h2><p>${isPdf ? 'Search for “ridge” in both PDFs to check the text layer. Compare the fine detail in the sky at full zoom.' : 'Both exports measure 1100 × 630 pixels. Zoom in to compare the color gradients in the sky.'}</p>
  <div class="samples">${download(original, 'Original')}${download(sample, 'Compressed')}</div></div></section>`;
}
function relevantGuides(group, exclude = '') {
  return guides.filter(
    ([slug]) =>
      slug !== exclude &&
      ((group.includes('PDF') && slug.includes('pdf')) ||
        (group.includes('Image') && /image|signature/.test(slug)) ||
        (group.includes('Video') && slug.includes('video'))),
  );
}
const toolNotes = {
  'compress-pdf-to-200kb': `If the result is above 200,000 bytes, use ${link('split-pdf', 'Split PDF')} to remove blank pages. For a scan, try “Smaller, image-based PDF”. That option flattens the document, so stay with “Keep selectable text” if someone needs to search the file.`,
  'compress-pdf-to-1mb': `Have separate files? Use ${link('merge-pdf', 'Merge PDF')} for one upload or the ${link('batch-compress', 'batch compressor')} for a 1 MB limit per file. Three separate files of 400 KB each already total 1.2 MB before merging.`,
  'compress-pdf-to-2mb': `For ten pages, 2 MB gives you about 200 KB per page. Check which photos take the most space and replace oversized images in the original. If the upload accepts individual parts, you can ${link('split-pdf', 'split the PDF by page range')}.`,
  'resize-image': `For example, a 1200 × 900 image becomes 600 × 450 when you halve the width with Lock proportions on. For a specific crop and a KB range, use the ${link('photo-for-forms', 'form photo maker')}.`,
  'tools/image-converter': `If the converted JPG still exceeds your upload limit, use the ${link('tools/image-compressor', 'image compressor')} and enter the maximum in KB. You can keep the same pixel dimensions.`,
  'tools/rotate-pdf': `Need to fix one page in the middle? Use ${link('split-pdf', 'Split PDF')} to save the pages before it, the problem page and the pages after it as separate files. Rotate that page, then ${link('merge-pdf', 'merge the three parts')} in order.`,
  'tools/watermark-pdf': `Check the result on a light page and a dark one. A watermark leaves the original content underneath it. To leave out an entire page, use ${link('split-pdf', 'Split PDF')} before adding your label.`,
};
function toolPage(tool, path, name, description, size = '', tip = tool.tip) {
  const compress = Boolean(targets[tool.id]);
  const related = tools.filter(
    (t) => t.id !== tool.id && tool.group.split(' ').some((g) => t.group.includes(g)),
  );
  const guideLinks = relevantGuides(tool.group);
  const heading = size ? name.replace(size, '<span>' + size + '</span>') : name;
  const title =
    {
      'photo-for-forms': 'Resize Photo to 350 × 450 Pixels or Custom Size',
      'signature-maker': 'Resize Signature to Exact Pixels and KB',
      'batch-compress': 'Batch Compress Images and PDFs to a Size Limit',
      'compress-pdf-to-100kb': 'Compress PDF to 100KB and Keep Selectable Text',
      'compress-pdf-to-200kb': 'Compress PDF to 200KB Online for Forms and Scans',
      'compress-pdf-to-1mb': 'Compress PDF to 1MB and Check the Final Size',
      'compress-pdf-to-2mb': 'Reduce a PDF to 2MB for Upload',
      'resize-image': 'Resize an Image by Width and Height in Pixels',
      'tools/image-converter': 'Convert Images Between JPG, PNG and WebP',
      'tools/rotate-pdf': 'Rotate PDF Pages by 90°, 180° or 270°',
      'tools/watermark-pdf': 'Add a Text Watermark to Every PDF Page',
      'compress-image-to-50kb': 'Compress Photo to 50KB for Online Forms',
    }[path] || (compress && !size ? name + ' to a Target Size in KB or MB' : name + ' Online Free');
  const intro =
    {
      photo:
        'Crop a passport photo to 350 × 450 pixels or custom dimensions. Set the minimum and maximum KB together.',
      signature:
        'Crop a scanned signature, choose exact dimensions and check that it fits your KB range.',
      batch:
        'Set one size limit per file for JPG, PNG, WebP and PDF. Download your results together as a ZIP.',
    }[tool.id] || description;
  const summary = {
    'compress-pdf-to-200kb':
      'Reduce a PDF to 200 KB for an online form. Keep text selectable or compress a scanned copy, then check the exact byte count before you download.',
    'compress-pdf-to-1mb':
      'Compress a PDF to 1 MB (1,000,000 bytes) in your browser. Try the text-preserving option first and check the final size of your whole document.',
    'resize-image':
      'Set a photo’s width and height in pixels. Lock the proportions to avoid stretching, then save a JPG, PNG or WebP copy.',
  }[path];
  const body =
    hero({ id: tool.id, heading, description: intro, size }) +
    `<div class="wrap sections narrow">
  <section><h2>${size ? 'How to meet the ' + size + ' limit' : 'Tips for this tool'}</h2>
  ${compress ? `<p>Choose your file, ${size ? 'check the ' + size + ' preset' : 'enter a maximum in KB or MB'} and select Compress. Check the result in bytes before downloading. One KB here is 1,000 bytes.</p>` : ''}
  <p>${tip}</p>${toolNotes[path] ? `<p>${toolNotes[path]}</p>` : ''}${compress ? sizeLinks(tool.id, path) : ''}</section>
  ${example(path)}
  ${related.length ? `<section><h2>Related tools</h2>${cards(related)}</section>` : ''}
  ${reading(guideLinks)}</div>`;
  page(
    path,
    title,
    summary || (size
      ? description + ' ' + tip.split('. ')[0].replace(/\.$/, '') + '.'
      : intro + ' Free in your browser, with local processing.'),
    body,
    'WebApplication',
  );
}
for (const tool of tools) toolPage(tool, tool.path, tool.name, tool.description);
for (const [key, sizes] of Object.entries(targets)) {
  const tool = tools.find((t) => t.id === (key === 'signature' ? 'image' : key));
  for (const [size, tip] of Object.entries(sizes)) {
    const noun = key === 'pdf' ? 'PDF' : key;
    const path = 'compress-' + key + '-to-' + size.toLowerCase();
    const description = {
      image: 'Reduce a JPG, PNG or WebP photo',
      signature: 'Shrink your scanned signature',
      pdf: 'Reduce a document or scanned PDF',
      video: 'Trim and compress a clip',
    }[key];
    toolPage(
      tool,
      path,
      `Compress ${noun} to ${size}`,
      `${description} to ${size} or less in your browser.`,
      size,
      tip,
    );
  }
}
function article(path, title, desc, html, type) {
  page(
    path,
    title,
    desc,
    `<article class="wrap">${link('', icon('arrow-left') + ' All tools')}<h1>${title}</h1>${html}</article>`,
    type,
  );
}
for (const [slug, title, target, lead, ...sections] of guides) {
  const label = target.replaceAll('-', ' ').replace(/kb|mb|pdf/g, (s) => s.toUpperCase());
  const content = sections
    .map((section) => {
      const [name, text] = section.split('|');
      const copy = text
        .replace('Split PDF', link('split-pdf', 'Split PDF'))
        .replace('form photo maker', link('photo-for-forms', 'form photo maker'))
        .replace(
          'Use the pixel dimensions on the form.',
          'Enter the pixel dimensions from your form in the ' +
            link('signature-maker', 'signature resizer') +
            '.',
        );
      return `<h2>${name}</h2><p>${copy}</p>`;
    })
    .join('');
  article(
    'guides/' + slug,
    title,
    lead,
    `<p>${lead}</p><a class="primary" href="/${target}">${label[0].toUpperCase() + label.slice(1)} ${icon('arrow-right')}</a>${content}${reading(relevantGuides(slug.includes('pdf') ? 'PDF' : slug.includes('video') ? 'Video' : 'Image', slug).slice(0, 4))}`,
    'Article',
  );
}
article(
  'about',
  'About TargetCompress',
  'Learn how TargetCompress processes images, documents and videos on your device.',
  '<p>TargetCompress helps you meet upload limits for forms, email attachments and shared videos. Pick a maximum size and check the resulting file before you use it.</p><h2>How it works</h2><p>The tools use your browser to resize images, rebuild documents and encode video. The site downloads the processing code when needed. Larger files take more time and memory, especially on phones.</p><p>Advertising supports the free tools. See our <a href="/privacy">privacy policy</a> for details or <a href="/contact">contact us</a> about a problem.</p>',
  'AboutPage',
);
article(
  'contact',
  'Contact and support',
  'Contact TargetCompress for help with file compression or conversion in your browser.',
  '<p>For help or feedback, email <a href="mailto:support@targetcompress.in">support@targetcompress.in</a>.</p><h2>Reporting a problem</h2><p>Include the tool name, device, browser, original file type, target size and the message you saw. Keep personal documents and private files on your device.</p>',
  'ContactPage',
);
article(
  'privacy',
  'Privacy policy',
  'How TargetCompress handles file processing, browser storage, advertising and analytics.',
  readFileSync('privacy.html', 'utf8'),
);
article(
  'terms',
  'Terms of service',
  'Terms for using the free image, PDF and video tools at TargetCompress.',
  readFileSync('terms.html', 'utf8'),
);
writeFileSync(
  'dist/icons.svg',
  '<svg xmlns="http://www.w3.org/2000/svg">' +
    [...icons]
      .map((name) => {
        const source = readFileSync('node_modules/lucide-static/icons/' + name + '.svg', 'utf8');
        return source
          .slice(source.indexOf('<svg'))
          .replace('<svg', '<symbol id="' + name + '"')
          .replace('</svg>', '</symbol>')
          .replace('width="24"', '')
          .replace('height="24"', '');
      })
      .join('') +
    '</svg>',
);
writeFileSync(
  'dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((url) => '<url><loc>' + url + '</loc></url>').join('\n')}
</urlset>`,
);
const publicPaths = paths.map((url) => new URL(url).pathname);
for (const name of readdirSync('dist')) {
  if (/\.(js|css|woff2|svg|webmanifest|png)$/.test(name) && !['sw.js', 'og-image.png'].includes(name)) {
    publicPaths.push('/' + name);
  }
}
for (const name of readdirSync('static/examples')) publicPaths.push('/examples/' + name);
writeFileSync(
  'dist/sw.js',
  'const publicPaths = ' + JSON.stringify(publicPaths) + ';\n' + readFileSync('worker.js', 'utf8'),
);
console.log('Generated ' + paths.length + ' pages');
