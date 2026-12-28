import type { PendingImageData } from '@/components/ImageUploadField';

export interface PercentCropRect {
  x: number; // 0..100
  y: number; // 0..100
  width: number; // 0..100
  height: number; // 0..100
}

export interface PixelCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CroppedImageEntry extends PendingImageData {
  width: number;
  height: number;
  cropPercent?: PercentCropRect;
  objectUrl: string; // blob: URL for temporary preview & cleanup
}

/**
 * Converts a percentage crop rectangle (0..100) into clamped natural pixel coordinates.
 * Works identically at any CSS zoom level or responsive screen width.
 */
export function computeSourceCropRect(
  percentCrop: PercentCropRect,
  naturalWidth: number,
  naturalHeight: number
): PixelCropRect {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);

  const clampedX = Math.max(0, Math.min(99.5, Number.isFinite(percentCrop.x) ? percentCrop.x : 0));
  const clampedY = Math.max(0, Math.min(99.5, Number.isFinite(percentCrop.y) ? percentCrop.y : 0));
  const maxWidth = 100 - clampedX;
  const maxHeight = 100 - clampedY;
  const clampedWidth = Math.max(
    0.5,
    Math.min(maxWidth, Number.isFinite(percentCrop.width) ? percentCrop.width : 0)
  );
  const clampedHeight = Math.max(
    0.5,
    Math.min(maxHeight, Number.isFinite(percentCrop.height) ? percentCrop.height : 0)
  );

  const x = Math.round((clampedX / 100) * safeW);
  const y = Math.round((clampedY / 100) * safeH);
  const width = Math.max(1, Math.min(safeW - x, Math.round((clampedWidth / 100) * safeW)));
  const height = Math.max(1, Math.min(safeH - y, Math.round((clampedHeight / 100) * safeH)));

  return { x, y, width, height };
}

/**
 * Renders the selected percentage region from an HTMLImageElement onto an offscreen canvas
 * at full natural resolution, returning a File + temporary blob object URL compatible with
 * the existing ImageUploadField (PendingImageData).
 */
export async function cropImageToPendingData(
  image: HTMLImageElement,
  percentCrop: PercentCropRect,
  filename: string
): Promise<CroppedImageEntry> {
  const natW = image.naturalWidth || image.width;
  const natH = image.naturalHeight || image.height;
  if (!natW || !natH) {
    throw new Error('Image is not ready to crop yet.');
  }

  const rect = computeSourceCropRect(percentCrop, natW, natH);
  if (rect.width < 4 || rect.height < 4) {
    throw new Error('Selected crop area is too small. Drag a larger rectangle.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = rect.width;
  canvas.height = rect.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering is not available in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Use crisp white backing in case source PNG has transparent edges
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, rect.width, rect.height);
  ctx.drawImage(
    image,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    rect.width,
    rect.height
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to generate cropped image file.'));
      },
      'image/png',
      1.0
    );
  });

  const safeName = filename.endsWith('.png') ? filename : `${filename}.png`;
  const file = new File([blob], safeName, { type: 'image/png' });
  const objectUrl = URL.createObjectURL(blob);

  return {
    dataUrl: objectUrl,
    objectUrl,
    file,
    mimeType: 'image/png',
    sizeBytes: file.size,
    name: safeName,
    width: rect.width,
    height: rect.height,
    cropPercent: {
      x: percentCrop.x,
      y: percentCrop.y,
      width: percentCrop.width,
      height: percentCrop.height,
    },
  };
}

/**
 * Wraps an uploaded replacement File as a temporary CroppedImageEntry using an object URL
 * so it can be previewed cleanly before being transferred to the main form.
 */
export async function fileToCroppedPreview(
  file: File,
  fallbackName: string
): Promise<CroppedImageEntry> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }
  const objectUrl = URL.createObjectURL(file);
  const dims = await new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth || 0, height: img.naturalHeight || 0 });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = objectUrl;
  });

  return {
    dataUrl: objectUrl,
    objectUrl,
    file,
    mimeType: file.type || 'image/png',
    sizeBytes: file.size,
    name: file.name || fallbackName,
    width: dims.width,
    height: dims.height,
  };
}

export function revokeCroppedEntryUrl(entry: CroppedImageEntry | null | undefined): void {
  if (entry?.objectUrl && entry.objectUrl.startsWith('blob:')) {
    URL.revokeObjectURL(entry.objectUrl);
  }
}

export type MultiCropSlotId = 'question' | 'A' | 'B' | 'C' | 'D';
export type MultiCropPreset = 'vertical' | 'grid';
export type ResizeHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

export const MULTI_CROP_SLOTS: readonly MultiCropSlotId[] = [
  'question',
  'A',
  'B',
  'C',
  'D',
] as const;

export const MIN_CROP_BOX_PERCENT = 2;

export function getDefaultMultiCropRects(
  preset: MultiCropPreset = 'vertical'
): Record<MultiCropSlotId, PercentCropRect> {
  if (preset === 'grid') {
    return {
      question: { x: 4, y: 4, width: 92, height: 28 },
      A: { x: 4, y: 36, width: 44, height: 18 },
      B: { x: 52, y: 36, width: 44, height: 18 },
      C: { x: 4, y: 58, width: 44, height: 18 },
      D: { x: 52, y: 58, width: 44, height: 18 },
    };
  }
  return {
    question: { x: 4, y: 3, width: 92, height: 25 },
    A: { x: 4, y: 31, width: 92, height: 14 },
    B: { x: 4, y: 48, width: 92, height: 14 },
    C: { x: 4, y: 65, width: 92, height: 14 },
    D: { x: 4, y: 82, width: 92, height: 14 },
  };
}

function roundPct(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Applies a pointer drag/resize delta (in percentage of the displayed image, 0..100)
 * independently to a single crop rectangle, keeping it strictly within [0, 100]
 * and enforcing a minimum box size.
 */
export function applyMultiCropDelta(
  startRect: PercentCropRect,
  handle: ResizeHandle,
  deltaXPercent: number,
  deltaYPercent: number,
  minSizePercent: number = MIN_CROP_BOX_PERCENT
): PercentCropRect {
  const safeMin = Math.max(0.5, Math.min(50, minSizePercent));
  const dx = Number.isFinite(deltaXPercent) ? deltaXPercent : 0;
  const dy = Number.isFinite(deltaYPercent) ? deltaYPercent : 0;

  if (handle === 'move') {
    const width = Math.max(safeMin, Math.min(100, startRect.width));
    const height = Math.max(safeMin, Math.min(100, startRect.height));
    const x = Math.max(0, Math.min(100 - width, startRect.x + dx));
    const y = Math.max(0, Math.min(100 - height, startRect.y + dy));
    return {
      x: roundPct(x),
      y: roundPct(y),
      width: roundPct(width),
      height: roundPct(height),
    };
  }

  let left = startRect.x;
  let right = startRect.x + startRect.width;
  let top = startRect.y;
  let bottom = startRect.y + startRect.height;

  if (handle.includes('w')) {
    left = Math.max(0, Math.min(right - safeMin, startRect.x + dx));
  }
  if (handle.includes('e')) {
    right = Math.min(100, Math.max(left + safeMin, startRect.x + startRect.width + dx));
  }
  if (handle.includes('n')) {
    top = Math.max(0, Math.min(bottom - safeMin, startRect.y + dy));
  }
  if (handle.includes('s')) {
    bottom = Math.min(100, Math.max(top + safeMin, startRect.y + startRect.height + dy));
  }

  return {
    x: roundPct(left),
    y: roundPct(top),
    width: roundPct(right - left),
    height: roundPct(bottom - top),
  };
}

export function rectsMatch(
  a: PercentCropRect | null | undefined,
  b: PercentCropRect | null | undefined,
  tolerance = 0.05
): boolean {
  if (!a || !b) return false;
  return (
    Math.abs(a.x - b.x) <= tolerance &&
    Math.abs(a.y - b.y) <= tolerance &&
    Math.abs(a.width - b.width) <= tolerance &&
    Math.abs(a.height - b.height) <= tolerance
  );
}

