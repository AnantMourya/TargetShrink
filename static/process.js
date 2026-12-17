import { ensurePdfLib } from './script-loader.js';
const value = (id) => document.getElementById(id)?.value;
const number = (id) => Number(value(id));
const checked = (id) => Boolean(document.getElementById(id)?.checked);

export async function pdfCompression(file, targetBytes, onProgress, method = 'keep') {
  await ensurePdfLib();
  const pdf = await window.PDFLib.PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  const original = { blob: file, filename: file.name };
  if (file.size <= targetBytes) return original;
  const filename = file.name.replace(/\.pdf$/i, '') + '-compressed.pdf';
  const { optimizePdfPhotos } = await import('./pdf-images.js');
  await optimizePdfPhotos(pdf, targetBytes, onProgress);
  const compact = new Blob([await pdf.save({ useObjectStreams: true })], { type: 'application/pdf' });
  const best = compact.size < file.size ? { blob: compact, filename } : original;
  if (best.blob.size <= targetBytes) return best;
  if (method === 'keep') {
    return {
      ...best,
      notice:
        'Keeping the text layer could not reach this limit. For scans, try the image-based option under Adjust settings.',
    };
  }
  const { compressPdfToTarget } = await import('./pdf-shrinker.js');
  const result = await compressPdfToTarget({ file, targetBytes, onProgress });
  if (result.blob.size >= best.blob.size) {
    URL.revokeObjectURL(result.outputUrl);
    return {
      ...best,
      notice: 'A smaller copy was unavailable. Try extracting only the required pages.',
    };
  }
  return { ...result, filename, notice: 'Pages are images. Check the fine print before submitting.' };
}

async function videoCompression(file, target, media, onProgress) {
  const gif = media.tagName === 'IMG';
  const start = gif ? 0 : number('start');
  const end = gif ? null : number('end');
  const format = value('format');
  if (!gif && (start >= end || end > media.duration))
    throw new Error('Choose a start before the end, within the clip duration.');
  const edited = checked('square') || checked('mute') || start > 0 || (!gif && end < media.duration);
  if (!edited && file.size <= target && file.name.toLowerCase().endsWith('.' + format))
    return { blob: file, filename: file.name };
  const { calculateCompressionPlan } = await import('./calculator.js');
  const { compressMedia } = await import('./compressor.js');
  const plan = calculateCompressionPlan({
    originalSize: file.size,
    duration: gif ? 3 : media.duration,
    width: media.videoWidth || media.naturalWidth,
    height: media.videoHeight || media.naturalHeight,
    isGif: gif,
    hasAudio: !gif,
    presetId: 'custom',
    customLimitBytes: target,
    safetyMargin: number('margin') / 100,
    forceMute: checked('mute'),
    targetFormat: format,
    cropSquare: checked('square'),
    qualityPreset: value('speed'),
    trimStart: start,
    trimEnd: end,
  });
  if (gif) {
    const index = plan.ffmpegArgs.indexOf('-t');
    if (index !== -1) plan.ffmpegArgs.splice(index, 2);
  }
  const result = await compressMedia({
    file,
    plan,
    onStatus: (text) => onProgress(0, text),
    onProgress: ({ percent }) => onProgress(percent, 'Encoding video… ' + percent + '%'),
  });
  if (!edited && file.name.toLowerCase().endsWith('.' + format) && result.blob.size >= file.size) {
    URL.revokeObjectURL(result.outputUrl);
    return {
      blob: file,
      filename: file.name,
      notice: 'Encoding produced a larger file. Trim the clip or choose another format.',
    };
  }
  return result;
}

export async function processFiles(mode, files, targetBytes, media, onProgress) {
  const file = files[0];
  const base = file.name.replace(/\.[^.]+$/, '');
  const format = value('format');
  if (mode === 'pdf') return pdfCompression(file, targetBytes, onProgress, value('method'));
  if (mode === 'video') return videoCompression(file, targetBytes, media, onProgress);
  if (mode === 'image') {
    if (file.size <= targetBytes && file.type === 'image/' + format)
      return { blob: file, filename: file.name };
    const { compressImageToTarget } = await import('./image-shrinker.js');
    const result = await compressImageToTarget({
      file,
      targetBytes,
      outputFormat: format,
      onProgress,
      keepDimensions: checked('keepDimensions'),
    });
    return { ...result, filename: base + '-compressed.' + (format === 'jpeg' ? 'jpg' : format) };
  }
  if (mode === 'resize' || mode === 'convert') {
    const image = await import('./image-tools.js');
    if (mode === 'convert') return image.convertImageFormat(file, format, 0.92, onProgress);
    const targetWidth = number('width');
    const targetHeight = number('height');
    if (
      !Number.isInteger(targetWidth) ||
      !Number.isInteger(targetHeight) ||
      targetWidth * targetHeight > 30000000
    )
      throw new Error('Use whole pixel dimensions up to 30 megapixels.');
    return image.resizeImage({ file, targetWidth, targetHeight, format, onProgress });
  }
  if (mode === 'pdf-word' || mode === 'word-pdf') {
    const doc = await import('./doc-converter.js');
    const convert = mode === 'pdf-word' ? doc.convertPdfToWord : doc.convertWordToPdf;
    return convert({ file, onProgress });
  }
  const pdf = await import('./pdf-tools.js');
  switch (mode) {
    case 'merge':
      return { blob: await pdf.mergePdfs(files, onProgress), filename: 'merged.pdf' };
    case 'split':
      return {
        blob: await pdf.splitPdf(file, value('range'), onProgress),
        filename: base + '-pages.pdf',
      };
    case 'rotate':
      return {
        blob: await pdf.rotatePdf(file, number('degrees'), value('pages'), onProgress),
        filename: base + '-rotated.pdf',
      };
    case 'watermark': {
      const blob = await pdf.watermarkPdf({
        file,
        text: value('text'),
        opacity: number('opacity') / 100,
        color: value('color'),
        onProgress,
      });
      return { blob, filename: base + '-marked.pdf' };
    }
    case 'pdf-images':
      return pdf.pdfToImages(file, format, value('scale') === 'high' ? 2 : 1.5, onProgress);
    case 'images-pdf': {
      const margin = { none: 0, small: 10, large: 30 }[value('margin')];
      return {
        blob: await pdf.imagesToPdf(files, value('orientation'), margin, onProgress),
        filename: 'images.pdf',
      };
    }
  }
}
