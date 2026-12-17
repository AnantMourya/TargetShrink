import { compressImageToTarget } from './image-shrinker.js';
import { pdfCompression } from './process.js';
import { ensureJsZip } from './script-loader.js';

const formats = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function fileType(file) {
  if (file.type && file.type !== 'application/octet-stream') return formats[file.type];
  const extension = file.name.split('.').pop().toLowerCase();
  if (extension === 'jpg') return 'jpeg';
  if (Object.values(formats).includes(extension)) return extension;
}

function size(n) {
  if (n < 1000) return n + ' B';
  if (n < 1e6) return Number((n / 1000).toFixed(2)) + ' KB';
  return Number((n / 1e6).toFixed(2)) + ' MB';
}

function outputName(name, format, used) {
  let base =
    name
      .replace(/\.[^.]*$/, '')
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .trim() || 'file';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(base)) base = '_' + base;
  const extension = format === 'jpeg' ? 'jpg' : format;
  let candidate = `${base}.${extension}`;
  let index = 2;
  while (used.has(candidate.normalize().toLowerCase())) {
    candidate = `${base} (${index++}).${extension}`;
  }
  used.add(candidate.normalize().toLowerCase());
  return candidate;
}

async function compressImage(file, targetBytes, outputFormat, keepDimensions, onProgress) {
  if (file.size <= targetBytes && fileType(file) === outputFormat) {
    // Verify small files too, so a corrupt image never gets marked as ready.
    const preview = new Image();
    preview.src = URL.createObjectURL(file);
    try {
      await preview.decode();
      return { blob: file };
    } finally {
      URL.revokeObjectURL(preview.src);
    }
  }
  return compressImageToTarget({ file, targetBytes, outputFormat, keepDimensions, onProgress });
}

export function initBatch(panel) {
  const $ = (id) => panel.querySelector('#' + id);
  const input = $('picker');
  const form = $('editor');
  const drop = $('drop');
  const list = $('selection');
  const result = $('result');
  const files = [];
  const urls = [];
  let busy = false;
  let stop = false;

  $('options').innerHTML = `
    <button id="more" type="button">+ Add files</button>
    <div class="row">
      <label>Maximum per file<input id="limit" type="number" value="200" min="0.001" step="any" required></label>
      <label>Unit<select id="unit"><option>KB</option><option>MB</option></select></label>
    </div>
    <div class="optionline">
      <button type="button">20 KB</button><button type="button">50 KB</button>
      <button type="button">100 KB</button><button type="button">200 KB</button>
      <button type="button">500 KB</button><button type="button">1 MB</button>
    </div>
    <div id="imageOptions">
    <label>Image format
      <select id="format"><option value="keep">Keep original format</option>
        <option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option>
      </select>
    </label>
    <label><input type="checkbox" id="keepDimensions"> Keep original pixel dimensions</label>
    <p id="imageHint"></p>
    </div>
    <label id="pdfOptions">PDF compression
      <select id="method"><option value="keep">Keep selectable text</option>
        <option value="scan">Allow image-based compression</option>
      </select>
    </label>
    <p id="pdfHint">Image-based pages lose selectable text, links and form fields.</p>`;
  $('run').textContent = 'Compress files';
  $('cancel').textContent = 'Stop after this file';
  $('progress').setAttribute('aria-label', 'Batch progress');
  for (const button of form.querySelectorAll('.optionline button')) {
    button.onclick = () => {
      const [limit, unit] = button.textContent.split(' ');
      $('limit').value = limit;
      $('unit').value = unit;
    };
  }

  function updateHints() {
    const formatNote =
      $('format').value === 'jpeg'
        ? 'JPG fills transparent areas with white.'
        : 'Animated images may become stills.';
    const sizeNote = $('keepDimensions').checked
      ? 'Some images may need a higher limit.'
      : 'Tight limits can reduce image dimensions.';
    $('imageHint').textContent = formatNote + ' ' + sizeNote;
    $('pdfHint').hidden = $('pdfOptions').hidden || $('method').value === 'keep';
  }
  $('format').onchange = $('method').onchange = $('keepDimensions').onchange = updateHints;

  function releaseResults() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.length = 0;
    result.replaceChildren();
    result.hidden = true;
    $('feedback').textContent = '';
    $('feedback').classList.remove('error');
  }

  function showEditor() {
    releaseResults();
    form.hidden = !files.length;
    drop.hidden = !form.hidden;
    list.replaceChildren();
    $('action').textContent = files.length === 1 ? '1 file' : files.length + ' files';
    const types = files.map(fileType);
    $('imageOptions').hidden = !types.some((type) => type && type !== 'pdf');
    $('pdfOptions').hidden = !types.includes('pdf');
    updateHints();
    files.forEach((file, index) => {
      const row = document.createElement('div');
      row.className = 'file';
      row.innerHTML = '<span><bdi></bdi><small></small></span><button type="button">Remove</button>';
      row.querySelector('bdi').textContent = file.name;
      const details = row.querySelector('small');
      const issue = !file.size ? 'Empty file' : !fileType(file) ? 'Choose a JPG, PNG, WebP or PDF' : '';
      details.textContent = issue || size(file.size);
      details.classList.toggle('warning', Boolean(issue));
      const remove = row.querySelector('button');
      remove.setAttribute('aria-label', 'Remove ' + file.name);
      remove.onclick = () => {
        files.splice(index, 1);
        showEditor();
        (list.querySelectorAll('button')[index] || (files.length ? $('more') : drop)).focus();
      };
      list.append(row);
    });
  }

  function reset() {
    files.length = 0;
    HTMLFormElement.prototype.reset.call(form);
    showEditor();
    drop.focus();
  }
  $('reset').onclick = reset;
  $('cancel').onclick = () => {
    stop = true;
    $('cancel').disabled = true;
    $('feedback').textContent = 'Finishing this file…';
  };
  function add(incoming) {
    if (busy || !incoming.length || !result.hidden) return;
    const adding = files.length > 0;
    for (const file of incoming) files.push(file);
    showEditor();
    list.scrollTop = adding ? list.scrollHeight : 0;
    $('more').focus({ preventScroll: true });
  }
  drop.onclick = $('more').onclick = () => input.click();
  input.onchange = () => {
    add(input.files);
    input.value = '';
  };
  panel.ondragover = (event) => {
    event.preventDefault();
    if (!busy && result.hidden) panel.classList.add('drag');
  };
  panel.ondragleave = (event) => {
    if (!panel.contains(event.relatedTarget)) panel.classList.remove('drag');
  };
  panel.ondrop = (event) => {
    event.preventDefault();
    panel.classList.remove('drag');
    add(event.dataTransfer.files);
  };

  function showResults(ready, limit) {
    form.hidden = true;
    result.hidden = false;
    result.innerHTML = `<h2 tabindex="-1"></h2><p></p><div class="batch-list" role="region" aria-label="File results" tabindex="0"></div>
      <div class="batch-actions">
        <button type="button" class="primary" id="zip">Download ZIP</button>
        <button type="button" id="again">Adjust settings</button>
        <button type="button" id="new">New batch</button>
      </div>`;
    const heading = result.querySelector('h2');
    heading.textContent = `${ready.length} of ${files.length} within ${limit}`;
    result.querySelector('p').textContent = ready.length
      ? 'The ZIP includes only files within the limit.'
      : 'Adjust the settings or choose other files to try again.';
    const results = result.querySelector('.batch-list');
    while (list.firstChild) results.append(list.firstChild);
    $('again').onclick = () => {
      showEditor();
      $('limit').focus();
    };
    $('new').onclick = reset;
    $('zip').hidden = !ready.length;
    $('zip').onclick = async () => {
      if (busy) return;
      busy = true;
      $('zip').disabled = $('again').disabled = $('new').disabled = true;
      $('feedback').textContent = 'Creating ZIP…';
      try {
        await ensureJsZip();
        const zip = new window.JSZip();
        for (const { name, blob } of ready) zip.file(name, blob);
        const archive = await zip.generateAsync({ type: 'blob' }, ({ percent }) => {
          $('zip').textContent = 'Packing ' + Math.floor(percent) + '%';
        });
        const link = document.createElement('a');
        link.id = 'zip';
        link.className = 'primary';
        link.href = URL.createObjectURL(archive);
        urls.push(link.href);
        link.download = 'TargetCompress.zip';
        link.textContent = 'Download ZIP';
        $('zip').replaceWith(link);
        link.click();
        $('feedback').textContent = '';
      } catch {
        $('zip').disabled = false;
        $('zip').textContent = 'Retry ZIP';
        $('feedback').textContent =
          'Could not create a ZIP. Download individual files or try a smaller batch.';
      } finally {
        $('again').disabled = $('new').disabled = false;
        busy = false;
      }
    };
    heading.focus();
  }

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy || !files.length || form.hidden) return;
    const limit = $('limit').value + ' ' + $('unit').value;
    const target = Math.floor(Number($('limit').value) * ($('unit').value === 'MB' ? 1e6 : 1000));
    if (!Number.isSafeInteger(target) || target < 1000) {
      $('feedback').textContent = 'Enter a limit of at least 1 KB per file.';
      $('feedback').classList.add('error');
      return;
    }
    busy = true;
    stop = false;
    for (const el of form.elements) el.disabled = el.id !== 'cancel';
    $('feedback').classList.remove('error');
    $('run').hidden = true;
    $('cancel').hidden = $('progress').hidden = false;
    const used = new Set();
    const ready = [];
    list.scrollTop = 0;
    for (const [index, file] of files.entries()) {
      const row = list.children[index];
      const details = row.querySelector('small');
      row.querySelector('button').remove();
      const type = fileType(file);
      if (!type || !file.size) continue;
      if (stop) {
        details.textContent = 'Skipped';
        continue;
      }
      const report = (percent) => {
        details.textContent = `Compressing… ${Math.round(percent)}%`;
        $('progress').value = (index * 100 + percent) / files.length;
      };
      $('feedback').textContent = `Processing file ${index + 1} of ${files.length}`;
      report(0);
      if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
      }
      try {
        const format = type === 'pdf' || $('format').value === 'keep' ? type : $('format').value;
        const output =
          type === 'pdf'
            ? await pdfCompression(file, target, report, $('method').value)
            : await compressImage(file, target, format, $('keepDimensions').checked, report);
        const { blob, notice } = output;
        if (!blob?.size) throw new Error('Empty result');
        const name = outputName(file.name, format, used);
        const fits = blob.size <= target;
        if (fits) ready.push({ name, blob });
        const link = document.createElement('a');
        link.download = name;
        link.href = output.outputUrl || URL.createObjectURL(blob);
        urls.push(link.href);
        link.textContent = 'Download';
        link.setAttribute('aria-label', 'Download ' + name);
        row.append(link);
        row.querySelector('bdi').textContent = name;
        const status = !fits ? 'Above limit' : blob === file ? 'Already fits' : 'Ready';
        details.textContent = `${file.size.toLocaleString('en-US')} → ${blob.size.toLocaleString('en-US')} bytes · ${status}`;
        if (notice) details.append(' · ' + notice);
        details.classList.toggle('warning', !fits);
      } catch (error) {
        details.textContent = 'Unable to process this file. Check its format and try again.';
        if (/password|encrypt/i.test(error.message)) details.textContent = 'Choose an unlocked PDF.';
        else if (/original dimensions/i.test(error.message)) details.textContent = error.message;
        details.classList.add('warning');
      }
    }
    $('feedback').textContent = '';
    $('progress').hidden = $('cancel').hidden = true;
    $('run').hidden = false;
    for (const el of form.elements) el.disabled = false;
    busy = false;
    showResults(ready, limit);
  };
}
