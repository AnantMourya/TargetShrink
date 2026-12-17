const $ = (id) => document.getElementById(id);
const formats = { jpeg: 'JPG', png: 'PNG', webp: 'WebP' };
const sizeText = (bytes) => (bytes / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' KB';

function controls(signature) {
  return `
    <div class="framing">
      <div class="crop-stage">
        <canvas id="crop" tabindex="0" role="img" aria-label="Crop preview" aria-describedby="moveHelp"></canvas>
      </div>
      <p id="moveHelp">Drag the image or use the arrow keys to position it.</p>
      <label class="row" for="zoom">Zoom <span id="zoomValue">100%</span></label>
      <input type="range" id="zoom" min="100" max="500" value="100">
      <div class="row">
        <label><input type="checkbox" id="fit" ${signature ? 'checked' : ''}> Fit whole image</label>
        <button type="button" id="center">Reset crop</button>
      </div>
    </div>
    <div class="requirements">
      <div class="row">
        <label>Width (px)<input id="width" type="number" inputmode="numeric" min="1" max="10000" value="${signature ? 140 : 350}" required></label>
        <label>Height (px)<input id="height" type="number" inputmode="numeric" min="1" max="10000" value="${signature ? 60 : 450}" required></label>
      </div>
      <div class="row">
        <label>Minimum (KB)<input id="minKB" type="number" inputmode="decimal" min="0" step="0.001" value="${signature ? 0 : 20}" required></label>
        <label>Maximum (KB)<input id="maxKB" type="number" inputmode="decimal" min="0.001" step="0.001" value="${signature ? 20 : 50}" required></label>
      </div>
      <p>Use 0 for the minimum if your form only lists a maximum. One KB is 1,000 bytes.</p>
      <label>Output format
        <select id="format"><option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select>
      </label>
      <p id="formatHelp"></p>
    </div>`;
}

function encode(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob?.size) reject(new Error('Could not encode these dimensions. Try a smaller image.'));
        else if (blob.type !== type)
          reject(new Error('This browser cannot export that format. Try JPG or PNG.'));
        else resolve(blob);
      },
      type,
      quality / 100,
    );
  });
}

// Only the encoder quality changes. The pixel dimensions stay locked to the form.
async function fitByteRange(canvas, format, minimum, maximum) {
  const type = 'image/' + format;
  const largest = await encode(canvas, type, 100);
  if (largest.size < minimum) {
    throw new Error(
      `The highest quality ${formats[format]} is ${sizeText(largest.size)}, below your minimum. Try a more detailed crop or a different format if your form allows it.`,
    );
  }
  if (largest.size <= maximum) return largest;
  if (format === 'png') {
    throw new Error(
      `This PNG is ${sizeText(largest.size)}. Try a simpler crop or switch to JPG or WebP if allowed.`,
    );
  }

  let low = 0;
  let high = 99;
  let best;
  while (low <= high) {
    const quality = Math.floor((low + high) / 2);
    const candidate = await encode(canvas, type, quality);
    if (candidate.size <= maximum) {
      best = candidate;
      low = quality + 1;
    } else {
      high = quality - 1;
    }
  }
  if (!best)
    throw new Error(
      'This crop exceeds the maximum even at the lowest quality. Try another crop or format.',
    );
  if (best.size < minimum) {
    throw new Error(
      `The closest smaller version is ${sizeText(best.size)}, below your minimum. Adjust the crop or try a different format.`,
    );
  }
  return best;
}

export function initPhoto(panel) {
  const signature = panel.dataset.tool === 'signature';
  const kind = signature ? 'signature' : 'photo';
  const picker = $('picker');
  const drop = $('drop');
  const form = $('editor');
  const result = $('result');
  panel.classList.add('form-maker');
  picker.accept = 'image/*';
  $('action').textContent = 'Frame your ' + kind;
  $('options').innerHTML = controls(signature);
  $('run').textContent = 'Create ' + kind;

  const preview = $('crop');
  const width = $('width');
  const height = $('height');
  const zoom = $('zoom');
  const fit = $('fit');
  const format = $('format');
  let source;
  let filename;
  let resultURL;
  let drag;
  let x = 0;
  let y = 0;

  function status(text = '', error = false) {
    $('feedback').textContent = text;
    $('feedback').classList.toggle('error', error);
  }

  function geometry() {
    const scaleX = width.valueAsNumber / source.naturalWidth;
    const scaleY = height.valueAsNumber / source.naturalHeight;
    const scale =
      ((fit.checked ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY)) * zoom.valueAsNumber) / 100;
    const w = source.naturalWidth * scale;
    const h = source.naturalHeight * scale;
    return { w, h, dx: (width.valueAsNumber - w) / 2, dy: (height.valueAsNumber - h) / 2 };
  }

  function draw(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('The browser could not allocate the image. Try smaller dimensions.');
    const { w, h, dx, dy } = geometry();
    ctx.setTransform(
      canvas.width / width.valueAsNumber,
      0,
      0,
      canvas.height / height.valueAsNumber,
      0,
      0,
    );
    if (format.value === 'jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width.valueAsNumber, height.valueAsNumber);
    } else {
      ctx.clearRect(0, 0, width.valueAsNumber, height.valueAsNumber);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, dx + x * Math.abs(dx), dy + y * Math.abs(dy), w, h);
  }

  function updatePreview() {
    status();
    if (!source || !width.validity.valid || !height.validity.valid) return;
    const scale = Math.min(620 / width.valueAsNumber, 510 / height.valueAsNumber);
    preview.width = Math.max(1, Math.round(width.valueAsNumber * scale));
    preview.height = Math.max(1, Math.round(height.valueAsNumber * scale));
    $('zoomValue').textContent = zoom.value + '%';
    $('formatHelp').textContent =
      format.value === 'jpeg' ? 'JPG fills empty areas with white.' : 'Empty areas stay transparent.';
    draw(preview);
  }

  function resetCrop() {
    x = y = 0;
    zoom.value = '100';
    updatePreview();
  }
  width.oninput = height.oninput = zoom.oninput = format.onchange = updatePreview;
  fit.onchange = $('center').onclick = resetCrop;
  $('minKB').oninput = $('maxKB').oninput = () => status();

  // Offsets run from -1 to +1 across the available space on each axis.
  function move(dx, dy) {
    const frame = geometry();
    const bounds = preview.getBoundingClientRect();
    if (frame.dx)
      x = Math.max(-1, Math.min(1, x + (dx * width.valueAsNumber) / bounds.width / Math.abs(frame.dx)));
    if (frame.dy)
      y = Math.max(
        -1,
        Math.min(1, y + (dy * height.valueAsNumber) / bounds.height / Math.abs(frame.dy)),
      );
    status();
    draw(preview);
  }
  function canMove() {
    return source && !$('run').disabled && width.validity.valid && height.validity.valid;
  }
  preview.onpointerdown = (event) => {
    if (!canMove() || !event.isPrimary) return;
    preview.setPointerCapture(event.pointerId);
    drag = event;
  };
  preview.onpointermove = (event) => {
    if (!canMove() || drag?.pointerId !== event.pointerId) return;
    move(event.clientX - drag.clientX, event.clientY - drag.clientY);
    drag = event;
  };
  preview.onlostpointercapture = () => {
    drag = null;
  };
  preview.onkeydown = (event) => {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = arrows[event.key];
    if (!direction || !canMove()) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    move(direction[0] * step, direction[1] * step);
  };

  async function choose(files) {
    if (drop.disabled || !files.length) return;
    if (files.length !== 1) return status('Choose one image at a time.', true);
    const file = files[0];
    if (!file.size || !file.type.startsWith('image/'))
      return status('Choose an image such as a JPG or PNG.', true);
    drop.disabled = true;
    status('Opening image…');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error();
      source = image;
      filename = file.name.replace(/\.[^.]+$/, '');
      $('selection').textContent =
        `${file.name} · ${source.naturalWidth} × ${source.naturalHeight} px · ${sizeText(file.size)}`;
      resetCrop();
      drop.hidden = true;
      form.hidden = false;
      preview.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'nearest' });
    } catch {
      status('This image could not be opened. Try saving a copy as JPG or PNG first.', true);
    } finally {
      URL.revokeObjectURL(url);
      drop.disabled = false;
    }
  }
  drop.onclick = () => picker.click();
  picker.onchange = () => {
    choose(picker.files);
    picker.value = '';
  };
  drop.ondragover = (event) => {
    event.preventDefault();
    drop.classList.add('drag');
  };
  drop.ondragleave = () => drop.classList.remove('drag');
  drop.ondrop = (event) => {
    event.preventDefault();
    drop.classList.remove('drag');
    choose(event.dataTransfer.files);
  };

  function clearResult() {
    if (resultURL) URL.revokeObjectURL(resultURL);
    resultURL = null;
    result.replaceChildren();
    result.hidden = true;
    status();
  }
  function startOver() {
    clearResult();
    source = null;
    preview.width = 1;
    $('selection').replaceChildren();
    // The shared editor's #reset button shadows the form's reset method.
    HTMLFormElement.prototype.reset.call(form);
    form.hidden = true;
    drop.hidden = false;
    drop.focus();
  }
  $('reset').onclick = startOver;

  async function showResult(blob, minimum, maximum) {
    resultURL = URL.createObjectURL(blob);
    const image = new Image();
    image.src = resultURL;
    image.alt = 'Finished ' + kind;
    await image.decode();
    if (
      image.naturalWidth !== width.valueAsNumber ||
      image.naturalHeight !== height.valueAsNumber ||
      blob.size < minimum ||
      blob.size > maximum ||
      blob.type !== 'image/' + format.value
    ) {
      throw new Error('The exported image did not match the requested settings. Try another format.');
    }
    const extension = formats[format.value];
    result.innerHTML = `<h2 tabindex="-1">Matches your requirements</h2>
      <div class="photo-report">
        <dl>
          <dt>Dimensions</dt><dd>${image.naturalWidth} × ${image.naturalHeight} px</dd>
          <dt>Format</dt><dd>${extension}</dd>
          <dt>File size</dt><dd>${sizeText(blob.size)} · ${blob.size.toLocaleString('en-US')} bytes</dd>
        </dl>
      </div>
      <a class="primary" id="download">Download ${extension}</a>
      <button type="button" id="again">Adjust settings</button> · <button type="button" id="new">New image</button>`;
    result.querySelector('.photo-report').prepend(image);
    $('download').href = resultURL;
    $('download').download =
      `${filename}-${image.naturalWidth}x${image.naturalHeight}.${extension.toLowerCase()}`;
    $('again').onclick = () => {
      clearResult();
      form.hidden = false;
      preview.focus();
    };
    $('new').onclick = startOver;
    status();
    form.hidden = true;
    result.hidden = false;
    result.querySelector('h2').focus();
  }

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!source || $('run').disabled) return;
    const minimum = Math.round($('minKB').valueAsNumber * 1000);
    const maximum = Math.round($('maxKB').valueAsNumber * 1000);
    if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum))
      return status('Enter a valid file size in KB.', true);
    if (minimum > maximum) return status('Minimum size must be at or below the maximum.', true);
    if (width.valueAsNumber * height.valueAsNumber > 30000000)
      return status('Choose dimensions up to 30 megapixels.', true);
    for (const control of form.elements) control.disabled = true;
    status('Checking dimensions and file size…');
    const canvas = document.createElement('canvas');
    try {
      canvas.width = width.valueAsNumber;
      canvas.height = height.valueAsNumber;
      draw(canvas);
      const blob = await fitByteRange(canvas, format.value, minimum, maximum);
      await showResult(blob, minimum, maximum);
    } catch (error) {
      clearResult();
      status(error.message || 'Could not create this image. Try another format.', true);
    } finally {
      canvas.width = 1;
      for (const control of form.elements) control.disabled = false;
    }
  };
}
