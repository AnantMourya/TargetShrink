const $ = (id) => document.getElementById(id);
$('theme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('tc-theme', next);
  } catch {}
};
function toggleMenu(open) {
  $('menu').setAttribute('aria-expanded', String(open));
  $('nav').classList.toggle('open', open);
}
$('menu').onclick = () => toggleMenu(!$('nav').classList.contains('open'));
document.addEventListener('click', (event) => {
  if (!event.target.closest('#menu')) toggleMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') toggleMenu(false);
});
for (const tab of document.querySelectorAll('.tabs button')) {
  tab.onclick = () => {
    for (const button of tab.parentNode.children)
      button.setAttribute('aria-pressed', String(button === tab));
    for (const card of document.querySelectorAll('.card')) {
      card.hidden =
        tab.textContent !== 'All' && !card.dataset.group.split(' ').includes(tab.textContent);
    }
  };
}
const panel = document.querySelector('.panel');
if (panel) {
  const tool = panel.dataset.tool;
  if (tool === 'photo' || tool === 'signature') {
    const { initPhoto } = await import('./photo.js');
    initPhoto(panel);
  } else if (tool === 'batch') {
    const { initBatch } = await import('./batch.js');
    initBatch(panel);
  } else {
    init(panel);
  }
}

function bytes(n) {
  return n.toLocaleString('en-US') + ' bytes';
}
function kind(file) {
  if (/\.pdf$/i.test(file.name)) return 'pdf';
  if (/\.docx$/i.test(file.name)) return 'docx';
  if (/\.(gif|mp4|webm|mov|avi|mkv|m4v)$/i.test(file.name)) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return '';
}
function field(id, name, value, extra = '') {
  return `<label>${name}<input id="${id}" type="number" value="${value}" step="any" min="0.001" required ${extra}></label>`;
}
function select(id, name, choices) {
  return `<label>${name}<select id="${id}">${Object.entries(choices)
    .map(([v, label]) => `<option value="${v}">${label}</option>`)
    .join('')}</select></label>`;
}
const check = (id, name, on = false) =>
  `<label><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${name}</label>`;
const row = (...fields) => '<div class="row">' + fields.join('') + '</div>';
const actions = {
  image: 'Compress image',
  pdf: 'Compress PDF',
  video: 'Compress video',
  resize: 'Resize image',
  convert: 'Convert image',
  merge: 'Merge PDFs',
  split: 'Extract pages',
  rotate: 'Rotate PDF',
  watermark: 'Watermark PDF',
  'pdf-images': 'Export images',
  'images-pdf': 'Create PDF',
  'word-pdf': 'Convert to PDF',
  'pdf-word': 'Convert to Word',
};
const presets = {
  image: ['20KB', '50KB', '100KB', '200KB', '500KB', '1MB'],
  pdf: ['50KB', '100KB', '200KB', '500KB', '1MB', '2MB'],
  video: ['128KB', '5MB', '10MB', '20MB', '25MB', '50MB'],
};

function init(panel) {
  const { tool, size } = panel.dataset;
  const input = $('picker');
  const drop = $('drop');
  const form = $('editor');
  const options = $('options');
  const result = $('result');
  const urls = new Set();
  let files = [];
  let mode;
  let busy = false;
  let revision = 0;
  let media;
  function feedback(message = '', error = false) {
    $('feedback').textContent = message;
    $('feedback').classList.toggle('error', error);
  }
  function release() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  }
  function urlFor(file) {
    const url = URL.createObjectURL(file);
    urls.add(url);
    return url;
  }
  function clear() {
    revision++;
    release();
    feedback();
    files = [];
    media = null;
    input.value = '';
    drop.hidden = false;
    form.hidden = result.hidden = true;
    $('selection').replaceChildren();
    result.replaceChildren();
    options.replaceChildren();
  }
  $('reset').onclick = clear;
  drop.onclick = () => input.click();
  input.onchange = () => {
    if (input.files.length) choose([...input.files]);
    input.value = '';
  };
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('drag');
  };
  drop.ondragleave = () => drop.classList.remove('drag');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('drag');
    choose([...e.dataTransfer.files]);
  };
  function renderFiles() {
    const list = $('selection');
    list.replaceChildren();
    files.forEach((file, index) => {
      const item = document.createElement('div');
      item.className = 'file';
      const name = document.createElement('span');
      name.textContent = file.name;
      const details = document.createElement('small');
      details.textContent = bytes(file.size);
      if (media) {
        const width = media.naturalWidth || media.videoWidth;
        const height = media.naturalHeight || media.videoHeight;
        details.textContent += ` · ${width} × ${height} px`;
        if (media.tagName === 'VIDEO') media.controls = true;
        item.append(media);
      }
      name.append(details);
      item.append(name);
      if (input.multiple) {
        for (const [text, label, delta] of [
          ['↑', 'Move up', -1],
          ['↓', 'Move down', 1],
          ['×', 'Remove', 0],
        ]) {
          if (index + delta < 0 || index + delta >= files.length) continue;
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = text;
          button.setAttribute('aria-label', label + ' ' + file.name);
          button.onclick = () => {
            files.splice(index, 1);
            if (delta) files.splice(index + delta, 0, file);
            if (files.length) renderFiles();
            else clear();
          };
          item.append(button);
        }
      }
      list.append(item);
    });
    if (input.multiple) {
      const more = document.createElement('button');
      more.id = 'more';
      more.type = 'button';
      more.textContent = '+ Add files';
      more.onclick = () => input.click();
      list.append(more);
    }
  }
  async function choose(incoming) {
    if (busy || !incoming.length) return;
    feedback();
    if (!input.multiple && incoming.length > 1) return feedback('Choose one file at a time.', true);
    const expected =
      tool === 'home'
        ? ['pdf', 'image', 'video']
        : input.accept.startsWith('image')
          ? ['image']
          : input.accept === '.docx'
            ? ['docx']
            : tool === 'video'
              ? ['video']
              : ['pdf'];
    if (
      incoming.some(
        (f) =>
          !f.size ||
          !(expected.includes(kind(f)) || (expected.includes('image') && f.type === 'image/gif')),
      )
    ) {
      return feedback(
        'Choose a valid ' + expected.join(', ').toUpperCase() + ' file for this tool.',
        true,
      );
    }
    const id = ++revision;
    const file = incoming[0];
    mode = tool === 'home' ? kind(file) : tool;
    if (!input.multiple) {
      release();
      files = [];
      media = null;
      const isGif = /\.gif$/i.test(file.name);
      if (['image', 'convert', 'resize', 'video'].includes(mode)) {
        const video = mode === 'video' && !isGif;
        const preview = document.createElement(video ? 'video' : 'img');
        try {
          await new Promise((resolve, reject) => {
            preview.onerror = reject;
            if (video) preview.onloadedmetadata = resolve;
            else preview.onload = resolve;
            preview.src = urlFor(file);
          });
          if (video && !Number.isFinite(preview.duration)) throw Error();
        } catch {
          if (id === revision)
            feedback('Your browser could not open this file. Try another format.', true);
          return;
        }
        if (id !== revision) return;
        media = preview;
      }
    }
    const addingMore = input.multiple && files.length > 0;
    files.push(...incoming);
    renderFiles();
    if (addingMore) return;
    drop.hidden = true;
    form.hidden = false;
    $('action').textContent = actions[mode];
    $('run').textContent = actions[mode];
    configure();
  }
  function configure() {
    const formats = { jpeg: 'JPG', png: 'PNG', webp: 'WebP' };
    const format = (choices) => select('format', 'Output format', choices);
    if (presets[mode]) {
      const initial = size || { image: '100KB', pdf: '200KB', video: '10MB' }[mode];
      options.innerHTML =
        row(
          field('limit', 'Maximum size', parseFloat(initial)),
          select('unit', 'Unit', { KB: 'KB', MB: 'MB' }),
        ) +
        '<div class="optionline">' +
        presets[mode].map((v) => `<button type="button">${v}</button>`).join('') +
        '</div>';
      $('unit').value = initial.slice(-2);
      options.querySelectorAll('button').forEach(
        (button) =>
          (button.onclick = () => {
            $('limit').value = parseFloat(button.textContent);
            $('unit').value = button.textContent.slice(-2);
          }),
      );
    }
    const add = (html) => options.insertAdjacentHTML('beforeend', html);
    switch (mode) {
      case 'image':
        add(
          format(formats) +
            check('keepDimensions', 'Keep original pixel dimensions') +
            '<p>JPG fills transparency with white. Leave this unchecked to allow resizing. For a specific width and height, use the <a href="/photo-for-forms">form photo maker</a>.</p>',
        );
        if (files[0].type === 'image/webp') $('format').value = 'webp';
        break;
      case 'pdf':
        add(
          select('method', 'Compression method', {
            keep: 'Keep selectable text',
            scan: 'Smaller, image-based PDF',
          }) + '<p id="pdfNote"></p>',
        );
        $('method').onchange = () => {
          $('pdfNote').textContent =
            $('method').value === 'keep'
              ? 'Optimizes embedded JPG photos while retaining text and links. For scans, try the image-based option if this misses the limit.'
              : 'Converts pages to pictures. Selectable text, links and interactive fields will be lost. Check readability.';
        };
        $('method').onchange();
        break;
      case 'video': {
        const gif = media.tagName === 'IMG';
        add(
          row(
            format({ mp4: 'MP4', webm: 'WebM', gif: 'GIF', webp: 'Animated WebP' }),
            select('speed', 'MP4 encoding', {
              balanced: 'Balanced',
              fast: 'Fast',
              max_quality: 'Higher quality',
            }),
          ),
        );
        if (gif) $('format').value = 'gif';
        else {
          add(
            row(
              '<label>Start (seconds)<input type="number" id="start" min="0" step="any" value="0" required></label>',
              field('end', 'End (seconds)', media.duration),
            ),
          );
          add(check('mute', 'Mute audio'));
        }
        add(
          check('square', 'Center square crop') +
            field('margin', 'Safety margin (%)', 4, 'max="50"') +
            '<p>Video encoding downloads a 32 MB engine on first use. Keep this tab open.</p>',
        );
        break;
      }
      case 'resize': {
        const aspect = media.naturalWidth / media.naturalHeight;
        add(
          row(
            field('width', 'Width (px)', media.naturalWidth, 'max="10000"'),
            field('height', 'Height (px)', media.naturalHeight, 'max="10000"'),
          ) +
            check('lock', 'Lock proportions', true) +
            format({ auto: 'Original where supported', ...formats }),
        );
        $('width').oninput = () => {
          if ($('lock').checked) $('height').value = Math.max(1, Math.round($('width').value / aspect));
        };
        $('height').oninput = () => {
          if ($('lock').checked) $('width').value = Math.max(1, Math.round($('height').value * aspect));
        };
        $('lock').onchange = $('width').oninput;
        break;
      }
      case 'convert':
        add(format(formats) + '<p>Animated images export a single frame.</p>');
        if (files[0].type === 'image/jpeg') $('format').value = 'png';
        break;
      case 'split':
        add('<label>Pages to keep<input required id="range" placeholder="1, 3-5"></label>');
        break;
      case 'rotate':
        add(
          row(
            select('degrees', 'Clockwise rotation', { 90: '90°', 180: '180°', 270: '270°' }),
            select('pages', 'Pages', { all: 'All pages', odd: 'Odd pages', even: 'Even pages' }),
          ),
        );
        break;
      case 'watermark':
        add(
          '<label>Watermark text<input required maxlength="80" id="text" value="CONFIDENTIAL"></label>' +
            row(
              field('opacity', 'Opacity (%)', 25, 'max="90"'),
              select('color', 'Color', { gray: 'Gray', red: 'Red', blue: 'Blue' }),
            ),
        );
        break;
      case 'images-pdf':
        add(
          row(
            select('orientation', 'Page orientation', {
              auto: 'Auto',
              portrait: 'Portrait',
              landscape: 'Landscape',
            }),
            select('margin', 'Margin', { none: 'None', small: 'Small', large: 'Large' }),
          ),
        );
        $('margin').value = 'small';
        break;
      case 'pdf-images':
        add(
          row(
            format({ jpeg: 'JPG', png: 'PNG' }),
            select('scale', 'Resolution', { normal: 'Standard', high: 'High' }),
          ),
        );
        break;
      case 'pdf-word':
        add(
          '<p>Extracts selectable text only. Scanned pages need OCR. Check the reading order in the DOCX file.</p>',
        );
        break;
      case 'word-pdf':
        add('<p>Exports simple Latin text. Images, tables and styling may be lost.</p>');
        break;
    }
  }
  function progress(percent, message) {
    $('progress').value = percent;
    feedback(message);
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const target = $('limit')
      ? Math.floor(Number($('limit').value) * ($('unit').value === 'MB' ? 1e6 : 1000))
      : null;
    if (target !== null && (!Number.isSafeInteger(target) || target < 1000))
      return feedback('Enter a valid limit of at least 1 KB.', true);
    busy = true;
    $('progress').hidden = false;
    $('cancel').hidden = mode !== 'video';
    $('cancel').onclick = () => location.reload();
    for (const el of form.elements) if (el.id !== 'cancel') el.disabled = true;
    progress(0, 'Preparing your file…');
    try {
      const { processFiles } = await import('./process.js');
      const output = await processFiles(mode, files, target, media, progress);
      if (!output.blob?.size) throw new Error('The output was empty. Try another file.');
      display(output, target);
    } catch (error) {
      const message =
        error.message || 'This file could not be processed. Check its format and try again.';
      feedback(
        /encrypt|password/i.test(message)
          ? 'Choose an unlocked PDF. This file is password-protected.'
          : message,
        true,
      );
    } finally {
      busy = false;
      for (const el of form.elements) el.disabled = false;
      $('progress').hidden = $('cancel').hidden = true;
    }
  };
  function display(output, target) {
    const { blob, filename, notice } = output;
    const url = output.outputUrl || urlFor(blob);
    urls.add(url);
    const over = target && blob.size > target;
    const same = blob === files[0];
    const title = over
      ? 'Above your target'
      : same
        ? 'Your original already fits'
        : 'Your file is ready';
    feedback();
    form.hidden = true;
    result.hidden = false;
    result.innerHTML = `<h2 tabindex="-1" class="${over ? 'warning' : ''}">${title}</h2>
      <p>${bytes(files.reduce((total, f) => total + f.size, 0))} → <strong>${bytes(blob.size)}</strong>${target ? ' · Limit ' + bytes(target) : ''}</p>
      <div class="preview"></div><p id="notice"></p>
      <a class="primary" id="download">Download${same ? ' original' : ''}</a>
      <button type="button" id="again">Adjust settings</button> · <button type="button" id="new">New file</button>`;
    $('notice').textContent =
      notice || (over ? 'Try a larger target or reduce the source dimensions or length.' : '');
    $('download').href = url;
    $('download').download = filename;
    if (mode === 'image' && navigator.clipboard?.write && window.ClipboardItem) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'Copy image';
      copy.style.marginRight = '14px';
      copy.onclick = async () => {
        try {
          const png = createImageBitmap(blob).then((bitmap) => {
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            canvas.getContext('2d').drawImage(bitmap, 0, 0);
            bitmap.close();
            return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
          });
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
          copy.textContent = 'Copied';
        } catch {
          feedback('Clipboard access is unavailable. Use Download to save the image.', true);
        }
      };
      $('download').after(copy);
    }
    if (media && mode === 'image' && !same) {
      const preview = result.querySelector('.preview');
      preview.innerHTML = `<div class="comparison">
        <div class="wipe"><img alt="Compressed image"><img alt="Original image">
        <span class="divider" aria-hidden="true"></span>
        <input aria-label="Reveal original image" type="range" min="0" max="100" value="50"></div>
        <div class="row"><span>Original · ${media.naturalWidth} × ${media.naturalHeight}</span>
        <span>Result · ${output.width} × ${output.height}</span></div></div>`;
      const [compressed, original] = preview.querySelectorAll('img');
      compressed.src = url;
      original.src = media.src;
      const slider = preview.querySelector('input');
      slider.oninput = () => slider.parentElement.style.setProperty('--split', slider.value + '%');
      if (output.width !== media.naturalWidth || output.height !== media.naturalHeight) {
        $('notice').textContent +=
          ' Dimensions changed to meet the size limit. Choose Adjust settings to keep the original dimensions.';
      }
    } else if (media) {
      for (const [label, src, isVideo] of [
        ['Original', media.src, media.tagName === 'VIDEO'],
        ['Result', url, blob.type.startsWith('video/')],
      ]) {
        const figure = document.createElement('figure');
        const preview = document.createElement(isVideo ? 'video' : 'img');
        preview.controls = true;
        preview.src = src;
        figure.append(preview, label);
        preview.onload = () => figure.append(` · ${preview.naturalWidth} × ${preview.naturalHeight}`);
        result.querySelector('.preview').append(figure);
      }
    }
    $('again').onclick = () => {
      feedback();
      result.hidden = true;
      result.replaceChildren();
      URL.revokeObjectURL(url);
      urls.delete(url);
      form.hidden = false;
    };
    $('new').onclick = clear;
    result.querySelector('h2').focus();
  }
}
