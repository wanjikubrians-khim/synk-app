import { SNAP_MAX_BYTES, SNAP_MAX_DIMENSION, fitWithin } from './message-actions';

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that photo.'));
    };
    img.src = url;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));
}

/**
 * Shrinks a camera/gallery photo into a small JPEG for a snap so storage stays
 * light (typically 150-400 KB). Tries smaller sizes until it fits the bucket limit.
 */
export async function compressSnapImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pick a photo to send as a snap.');
  }
  const img = await loadImage(file);
  const attempts: Array<{ max: number; quality: number }> = [
    { max: SNAP_MAX_DIMENSION, quality: 0.82 },
    { max: SNAP_MAX_DIMENSION, quality: 0.7 },
    { max: 1200, quality: 0.7 },
    { max: 900, quality: 0.65 },
  ];

  for (const { max, quality } of attempts) {
    const { width, height } = fitWithin(img.naturalWidth || img.width, img.naturalHeight || img.height, max);
    if (!width || !height) break;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This device cannot prepare photos.');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await canvasToJpeg(canvas, quality);
    if (blob && blob.size > 0 && blob.size <= SNAP_MAX_BYTES) return blob;
  }
  throw new Error('That photo is too large to send as a snap.');
}
