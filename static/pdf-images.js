// Re-encode only standalone RGB JPEG streams. Text, vector artwork and page geometry stay in the original PDF.
export async function optimizePdfPhotos(pdf, targetBytes, progress) {
  const { PDFName, PDFRawStream } = window.PDFLib;
  const candidates = [];
  for (const [ref, stream] of pdf.context.enumerateIndirectObjects()) {
    if (!(stream instanceof PDFRawStream)) continue;
    const entry = (key) => stream.dict.get(PDFName.of(key))?.toString();
    if (
      entry('Subtype') !== '/Image' ||
      entry('Filter') !== '/DCTDecode' ||
      entry('ColorSpace') !== '/DeviceRGB' ||
      entry('BitsPerComponent') !== '8'
    )
      continue;
    if (['Mask', 'SMask', 'ImageMask', 'Decode', 'DecodeParms', 'Alternates', 'F'].some(entry)) continue;
    const data = stream.getContents();
    if (data.length > 6000) candidates.push({ ref, stream, data });
  }
  const total = candidates.reduce((sum, c) => sum + c.data.length, 0);
  const budget = Math.max(
    targetBytes * 0.25,
    targetBytes - Math.max(0, (await pdf.save()).length - total),
  );
  for (const [i, { ref, stream, data }] of candidates.entries()) {
    progress(
      Math.round((i * 90) / candidates.length),
      'Optimizing photo ' + (i + 1) + ' of ' + candidates.length,
    );
    let bitmap;
    try {
      bitmap = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }), {
        imageOrientation: 'none',
      });
      const canvas = document.createElement('canvas');
      const limit = (budget * 0.95 * data.length) / total;
      let scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
      let best = data;
      for (let pass = 0; pass < 4; pass++) {
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        if (Math.max(width, height) < 140) break;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, width, height);
        const encoded = await new Promise((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.82 - pass * 0.1),
        );
        if (!encoded) break;
        if (encoded.size < best.length) {
          best = new Uint8Array(await encoded.arrayBuffer());
          const dict = stream.dict.clone();
          dict.set(PDFName.of('Width'), pdf.context.obj(width));
          dict.set(PDFName.of('Height'), pdf.context.obj(height));
          pdf.context.assign(ref, PDFRawStream.of(dict, best));
        }
        if (best.length <= limit) break;
        scale *= Math.min(0.9, Math.sqrt(limit / best.length));
      }
    } catch {
      // The original stream remains in place if the browser cannot decode this image.
    } finally {
      bitmap?.close();
    }
  }
}
