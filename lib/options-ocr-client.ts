'use client';

import type { Worker } from 'tesseract.js';
import {
  extractOptionsFromOcrLines,
  extractQuestionAndOptionsFromOcrLines,
  type ExtractedOptionsResult,
  type ExtractedQuestionAndOptionsResult,
  type OcrLineInput,
  type RadioCircleBox,
} from './options-ocr';

export type OcrLanguage = 'eng+hin' | 'eng' | 'hin';

export interface OcrProgressUpdate {
  status: string;
  progress: number; // 0..100
}

let cachedWorker: Worker | null = null;
let cachedLang: OcrLanguage | null = null;
let workerInitPromise: Promise<Worker> | null = null;

async function loadImageElement(source: File | Blob | string): Promise<{
  img: HTMLImageElement;
  revoke: () => void;
}> {
  let url = '';
  let shouldRevoke = false;
  if (typeof source === 'string') {
    url = source;
  } else {
    url = URL.createObjectURL(source);
    shouldRevoke = true;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () =>
      resolve({
        img,
        revoke: () => {
          if (shouldRevoke) URL.revokeObjectURL(url);
        },
      });
    img.onerror = () => {
      if (shouldRevoke) URL.revokeObjectURL(url);
      reject(new Error('Could not read the uploaded screenshot image.'));
    };
    img.src = url;
  });
}

/**
 * Conservative connected-component detector for vertically aligned circular radio buttons
 * in the left margin of an MCQ options screenshot.
 * Returns verified circle boxes to paint white before OCR (while preserving row markers).
 */
function detectLeftRadioCircles(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  pad: number
): RadioCircleBox[] {
  // Compute Otsu-like binary threshold from grayscale histogram
  const hist = new Int32Array(256);
  const total = width * height;
  for (let i = 0; i < total; i++) {
    hist[gray[i]]++;
  }

  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let threshold = 165;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  threshold = Math.min(210, Math.max(110, threshold));

  // Binary mask: 1 = ink (dark), 0 = background (light)
  const ink = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    ink[i] = gray[i] < threshold ? 1 : 0;
  }

  const visited = new Uint8Array(total);
  const contentWidth = Math.max(1, width - pad * 2);
  const maxSearchX = pad + Math.floor(contentWidth * 0.28);

  const stack: number[] = [];

  interface ComponentCandidate {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    w: number;
    h: number;
    centerX: number;
    centerY: number;
    area: number;
    fillRatio: number;
    isRingOrDisk: boolean;
  }

  const candidates: ComponentCandidate[] = [];

  for (let y = pad; y < height - pad; y++) {
    const rowOff = y * width;
    for (let x = pad; x < maxSearchX; x++) {
      const idx = rowOff + x;
      if (ink[idx] === 0 || visited[idx] === 1) continue;

      // Iterative flood fill (4-connected + diagonals via 8-connected to keep thin rings unified)
      let x0 = x;
      let x1 = x;
      let y0 = y;
      let y1 = y;
      let area = 0;
      visited[idx] = 1;
      stack.push(idx);

      while (stack.length > 0) {
        const cur = stack.pop()!;
        const cx = cur % width;
        const cy = (cur - cx) / width;
        area++;
        if (cx < x0) x0 = cx;
        if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy;
        if (cy > y1) y1 = cy;

        // Abort oversized connected regions quickly
        if (area > 4500) continue;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= height) continue;
          const nRow = ny * width;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = nRow + nx;
            if (ink[nIdx] === 1 && visited[nIdx] === 0) {
              visited[nIdx] = 1;
              stack.push(nIdx);
            }
          }
        }
      }

      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      if (w < 12 || h < 12 || w > 76 || h > 76) continue;
      if (area > 4500) continue;
      const aspect = w / h;
      if (aspect < 0.72 || aspect > 1.38) continue;

      // Check symmetry & ring/disk shape
      const fillRatio = area / (w * h);
      const midX = Math.floor((x0 + x1) / 2);
      const midY = Math.floor((y0 + y1) / 2);

      // Center box (middle 36% of bounding box)
      const innerX0 = Math.floor(x0 + w * 0.32);
      const innerX1 = Math.ceil(x1 - w * 0.32);
      const innerY0 = Math.floor(y0 + h * 0.32);
      const innerY1 = Math.ceil(y1 - h * 0.32);
      let innerInk = 0;
      let innerTotal = 0;
      for (let yy = innerY0; yy <= innerY1; yy++) {
        for (let xx = innerX0; xx <= innerX1; xx++) {
          innerTotal++;
          if (ink[yy * width + xx] === 1) innerInk++;
        }
      }
      const innerFill = innerTotal > 0 ? innerInk / innerTotal : 0;

      // Corners should be mostly background for a circle (hollow or filled!)
      const cornerSize = Math.max(2, Math.floor(Math.min(w, h) * 0.16));
      let cornerInk = 0;
      let cornerTotal = 0;
      const cornerZones: Array<[number, number]> = [
        [x0, y0],
        [x1 - cornerSize + 1, y0],
        [x0, y1 - cornerSize + 1],
        [x1 - cornerSize + 1, y1 - cornerSize + 1],
      ];
      for (const [cx0, cy0] of cornerZones) {
        for (let yy = cy0; yy < cy0 + cornerSize; yy++) {
          for (let xx = cx0; xx < cx0 + cornerSize; xx++) {
            if (xx < 0 || xx >= width || yy < 0 || yy >= height) continue;
            cornerTotal++;
            if (ink[yy * width + xx] === 1) cornerInk++;
          }
        }
      }
      const cornerFill = cornerTotal > 0 ? cornerInk / cornerTotal : 1;

      // Quadrant symmetry check (radii match across TL/TR/BL/BR)
      let qTL = 0;
      let qTR = 0;
      let qBL = 0;
      let qBR = 0;
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          if (ink[yy * width + xx] === 0) continue;
          if (yy <= midY) {
            if (xx <= midX) qTL++;
            else qTR++;
          } else {
            if (xx <= midX) qBL++;
            else qBR++;
          }
        }
      }
      const maxQ = Math.max(qTL, qTR, qBL, qBR, 1);
      const minQ = Math.min(qTL, qTR, qBL, qBR);
      const symmetric = minQ / maxQ >= 0.45;

      const isHollowCircle = fillRatio >= 0.14 && fillRatio <= 0.56 && innerFill <= 0.25 && cornerFill <= 0.25 && symmetric;
      const isFilledOrSelectedCircle =
        fillRatio >= 0.52 && fillRatio <= 0.88 && innerFill >= 0.4 && cornerFill <= 0.22 && symmetric;

      if (!isHollowCircle && !isFilledOrSelectedCircle) continue;

      // Require clear horizontal white gap to the right AND actual option text ink beyond that gap
      const minGap = Math.max(6, Math.floor(w * 0.35));
      let hasInkToRightAfterGap = false;
      let sawInkInsideGap = false;
      for (let xx = x1 + 1; xx < Math.min(width - pad, x1 + 1 + minGap); xx++) {
        for (let yy = Math.max(pad, y0 - 2); yy <= Math.min(height - pad - 1, y1 + 2); yy++) {
          if (ink[yy * width + xx] === 1) {
            sawInkInsideGap = true;
            break;
          }
        }
        if (sawInkInsideGap) break;
      }
      if (sawInkInsideGap) continue;

      for (let xx = x1 + 1 + minGap; xx < width - pad; xx++) {
        for (let yy = Math.max(pad, y0 - 4); yy <= Math.min(height - pad - 1, y1 + 4); yy++) {
          if (ink[yy * width + xx] === 1) {
            hasInkToRightAfterGap = true;
            break;
          }
        }
        if (hasInkToRightAfterGap) break;
      }
      if (!hasInkToRightAfterGap) continue;

      candidates.push({
        x0,
        y0,
        x1,
        y1,
        w,
        h,
        centerX: (x0 + x1) / 2,
        centerY: (y0 + y1) / 2,
        area,
        fillRatio,
        isRingOrDisk: true,
      });
    }
  }

  if (candidates.length < 2) return [];

  // Keep only the largest vertically aligned column cluster (at least 2 radio buttons)
  let bestCluster: ComponentCandidate[] = [];
  for (const seed of candidates) {
    const tolX = Math.max(10, seed.w * 0.45);
    const cluster = candidates.filter(
      (c) =>
        Math.abs(c.centerX - seed.centerX) <= tolX &&
        c.w >= seed.w * 0.55 &&
        c.w <= seed.w * 1.8 &&
        c.h >= seed.h * 0.55 &&
        c.h <= seed.h * 1.8
    );
    if (cluster.length > bestCluster.length) {
      bestCluster = cluster;
    }
  }

  if (bestCluster.length < 2) return [];

  return bestCluster
    .sort((a, b) => a.centerY - b.centerY)
    .map((c) => ({
      x0: c.x0,
      y0: c.y0,
      x1: c.x1,
      y1: c.y1,
      centerX: c.centerX,
      centerY: c.centerY,
    }));
}

async function preprocessScreenshotForOcr(source: File | Blob | string): Promise<{
  canvas: HTMLCanvasElement;
  detectedCircles: RadioCircleBox[];
}> {
  const { img, revoke } = await loadImageElement(source);
  try {
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) {
      throw new Error('Invalid screenshot dimensions.');
    }

    // Upscale tiny screenshots so Tesseract gets sharp glyph edges, cap huge screenshots for speed
    let scale = 1;
    if (natW < 1000) scale = Math.max(scale, 1000 / natW);
    if (natH < 420) scale = Math.max(scale, 420 / natH);
    scale = Math.min(scale, 3.2);
    const maxDim = Math.max(natW * scale, natH * scale);
    if (maxDim > 2200) {
      scale *= 2200 / maxDim;
    }

    const innerW = Math.max(1, Math.round(natW * scale));
    const innerH = Math.max(1, Math.round(natH * scale));
    const pad = 32;
    const canvas = document.createElement('canvas');
    canvas.width = innerW + pad * 2;
    canvas.height = innerH + pad * 2;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context is not available.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, pad, pad, innerW, innerH);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const total = canvas.width * canvas.height;
    const gray = new Uint8ClampedArray(total);

    // 1. Grayscale conversion (composite alpha over white)
    for (let i = 0; i < total; i++) {
      const o = i * 4;
      const a = data[o + 3] / 255;
      const r = data[o] * a + 255 * (1 - a);
      const g = data[o + 1] * a + 255 * (1 - a);
      const b = data[o + 2] * a + 255 * (1 - a);
      gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }

    // 2. Auto-detect dark-mode screenshot (invert so text becomes dark on white)
    let edgeSum = 0;
    let edgeCount = 0;
    for (let x = pad; x < pad + innerW; x += 4) {
      edgeSum += gray[pad * canvas.width + x];
      edgeSum += gray[(pad + innerH - 1) * canvas.width + x];
      edgeCount += 2;
    }
    for (let y = pad; y < pad + innerH; y += 4) {
      edgeSum += gray[y * canvas.width + pad];
      edgeSum += gray[y * canvas.width + (pad + innerW - 1)];
      edgeCount += 2;
    }
    const avgEdgeLum = edgeCount > 0 ? edgeSum / edgeCount : 255;
    if (avgEdgeLum < 128) {
      for (let i = 0; i < total; i++) {
        gray[i] = 255 - gray[i];
      }
      // Restore white padding frame
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (x < pad || x >= pad + innerW || y < pad || y >= pad + innerH) {
            gray[y * canvas.width + x] = 255;
          }
        }
      }
    }

    // 3. Mild percentile contrast stretch inside content area (2nd..98th percentile)
    const hist = new Int32Array(256);
    for (let y = pad; y < pad + innerH; y++) {
      const rowOff = y * canvas.width;
      for (let x = pad; x < pad + innerW; x++) {
        hist[gray[rowOff + x]]++;
      }
    }
    const innerTotal = innerW * innerH;
    const lowCut = Math.floor(innerTotal * 0.015);
    const highCut = Math.floor(innerTotal * 0.985);
    let acc = 0;
    let pLow = 0;
    let pHigh = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= lowCut) {
        pLow = v;
        break;
      }
    }
    acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= highCut) {
        pHigh = v;
        break;
      }
    }
    const range = Math.max(40, pHigh - pLow);
    for (let i = 0; i < total; i++) {
      const stretched = ((gray[i] - pLow) * 255) / range;
      gray[i] = Math.max(0, Math.min(255, Math.round(stretched)));
    }

    // 4. Detect & conservatively mask left-column radio circles so Tesseract doesn't read them as "O" or "0"
    const detectedCircles = detectLeftRadioCircles(gray, canvas.width, canvas.height, pad);

    for (let i = 0; i < total; i++) {
      const v = gray[i];
      const o = i * 4;
      data[o] = v;
      data[o + 1] = v;
      data[o + 2] = v;
      data[o + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);

    // Paint verified circular radio buttons pure white with small margin
    if (detectedCircles.length > 0) {
      ctx.fillStyle = '#ffffff';
      for (const c of detectedCircles) {
        ctx.fillRect(
          Math.max(0, Math.floor(c.x0 - 3)),
          Math.max(0, Math.floor(c.y0 - 3)),
          Math.ceil(c.x1 - c.x0 + 7),
          Math.ceil(c.y1 - c.y0 + 7)
        );
      }
    }

    return { canvas, detectedCircles };
  } finally {
    revoke();
  }
}

async function getTesseractWorker(
  lang: OcrLanguage,
  onProgress?: (update: OcrProgressUpdate) => void
): Promise<Worker> {
  if (cachedWorker && cachedLang === lang) {
    return cachedWorker;
  }

  if (workerInitPromise) {
    try {
      await workerInitPromise;
    } catch {
      // Ignore prior failed init
    }
    if (cachedWorker && cachedLang === lang) {
      return cachedWorker;
    }
  }

  if (cachedWorker) {
    await cachedWorker.terminate().catch(() => {});
    cachedWorker = null;
    cachedLang = null;
  }

  workerInitPromise = (async () => {
    const Tesseract = await import('tesseract.js');
    const worker = await Tesseract.createWorker(lang, Tesseract.OEM.LSTM_ONLY, {
      logger: (m) => {
        if (!onProgress) return;
        const pct = Math.round((m.progress || 0) * 100);
        const label =
          m.status === 'loading tesseract core'
            ? 'Loading OCR engine...'
            : m.status === 'initializing tesseract'
              ? 'Initializing OCR...'
              : m.status === 'loading language traineddata'
                ? lang === 'eng+hin'
                  ? 'Loading English & Hindi language data...'
                  : lang === 'hin'
                    ? 'Loading Hindi language data...'
                    : 'Loading English language data...'
                : m.status === 'initializing api'
                  ? 'Preparing text detector...'
                  : m.status === 'recognizing text'
                    ? 'Reading options from screenshot...'
                    : 'Processing screenshot...';
        onProgress({ status: label, progress: pct });
      },
    });
    await worker.setParameters({
      tessedit_pageseg_mode: Tesseract.PSM.SINGLE_COLUMN,
      preserve_interword_spaces: '1',
    });
    cachedWorker = worker;
    cachedLang = lang;
    return worker;
  })();

  try {
    return await workerInitPromise;
  } finally {
    workerInitPromise = null;
  }
}

async function recognizeScreenshotLines(
  source: File | Blob | string,
  lang: OcrLanguage,
  onProgress?: (update: OcrProgressUpdate) => void,
  readingLabel = 'Reading text from screenshot...'
): Promise<{
  rawLines: OcrLineInput[];
  fallbackText: string;
  detectedCircles: RadioCircleBox[];
}> {
  onProgress?.({ status: 'Enhancing screenshot for OCR...', progress: 5 });
  const { canvas, detectedCircles } = await preprocessScreenshotForOcr(source);

  const worker = await getTesseractWorker(lang, onProgress);

  onProgress?.({ status: readingLabel, progress: 25 });
  const result = await worker.recognize(
    canvas,
    {},
    {
      text: true,
      blocks: true,
      tsv: false,
      hocr: false,
      layoutBlocks: false,
    }
  );

  // Extract all OCR lines with their exact word bounding boxes from Tesseract blocks
  const rawLines: OcrLineInput[] = [];
  const blocks = result.data.blocks || [];
  for (const block of blocks) {
    for (const paragraph of block.paragraphs || []) {
      for (const line of paragraph.lines || []) {
        rawLines.push({
          text: line.text || '',
          confidence: typeof line.confidence === 'number' ? line.confidence : 0,
          bbox: line.bbox,
          words: (line.words || []).map((w) => ({
            text: w.text || '',
            confidence: typeof w.confidence === 'number' ? w.confidence : 0,
            bbox: w.bbox,
          })),
        });
      }
    }
  }

  return {
    rawLines,
    fallbackText: result.data.text || '',
    detectedCircles,
  };
}

/**
 * Runs Tesseract.js OCR on an uploaded/pasted MCQ options screenshot and groups
 * extracted text lines into options A–D using coordinates and vertical spacing.
 */
export async function runOptionsScreenshotOcr(
  source: File | Blob | string,
  lang: OcrLanguage = 'eng+hin',
  onProgress?: (update: OcrProgressUpdate) => void
): Promise<ExtractedOptionsResult> {
  const { rawLines, fallbackText, detectedCircles } = await recognizeScreenshotLines(
    source,
    lang,
    onProgress,
    'Reading options from screenshot...'
  );

  onProgress?.({ status: 'Grouping vertically aligned options...', progress: 98 });
  return extractOptionsFromOcrLines(rawLines, {
    fallbackText,
    detectedCircles,
  });
}

/**
 * Runs the existing Tesseract.js OCR engine on a full MCQ screenshot containing
 * BOTH question text and options, separating them cleanly for review before import.
 */
export async function runQuestionAndOptionsOcr(
  source: File | Blob | string,
  lang: OcrLanguage = 'eng+hin',
  onProgress?: (update: OcrProgressUpdate) => void
): Promise<ExtractedQuestionAndOptionsResult> {
  const { rawLines, fallbackText, detectedCircles } = await recognizeScreenshotLines(
    source,
    lang,
    onProgress,
    'Reading question and options from screenshot...'
  );

  onProgress?.({ status: 'Separating question and options...', progress: 98 });
  return extractQuestionAndOptionsFromOcrLines(rawLines, {
    fallbackText,
    detectedCircles,
  });
}
