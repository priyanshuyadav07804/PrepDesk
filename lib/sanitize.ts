const ALLOWED_TAGS = new Set([
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'ul',
  'ol',
  'li',
  'p',
  'div',
  'br',
  'code',
  'pre',
  'sub',
  'sup',
  'blockquote',
  'h3',
  'h4',
]);

/**
 * Safely sanitizes rich text HTML produced by the editor.
 * Works identically in browser (DOMParser) and gracefully strips tags during SSR.
 */
export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml) return '';

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    const strippedDangerous = rawHtml
      .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template)[\s\S]*?>[\s\S]*?<\/\1>/gi, '')
      .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*\/?>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '');

    return strippedDangerous
      .replace(/<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?\/?>/g, (match, rawTag: string) => {
        const tag = rawTag.toLowerCase();
        const isClosing = match.startsWith('</');
        if (tag === 'br') return isClosing ? '' : '<br>';
        if (tag === 'div') return isClosing ? '</p>' : '<p>';
        if (!ALLOWED_TAGS.has(tag)) return '';
        return isClosing ? `</${tag}>` : `<${tag}>`;
      })
      .trim();
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const walk = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
      return null;
    }

    if (tag === 'br') {
      return document.createElement('br');
    }

    const container = ALLOWED_TAGS.has(tag)
      ? document.createElement(tag === 'div' ? 'p' : tag)
      : document.createDocumentFragment();

    Array.from(el.childNodes).forEach((child) => {
      const cleaned = walk(child);
      if (cleaned) container.appendChild(cleaned);
    });

    return container;
  };

  const out = document.createElement('div');
  Array.from(root.childNodes).forEach((child) => {
    const cleaned = walk(child);
    if (cleaned) out.appendChild(cleaned);
  });

  return out.innerHTML.trim();
}

export function extractPlainText(html: string): string {
  if (!html) return '';
  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function normalizeForDuplicateCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeQuestionHash(
  questionPlainText: string,
  options: { A: string; B: string; C: string; D: string }
): string {
  const q = normalizeForDuplicateCheck(questionPlainText);
  const opts = [options.A, options.B, options.C, options.D]
    .map((o) => normalizeForDuplicateCheck(o))
    .join('|');
  const combined = `${q}::${opts}`;
  let hash = 5381;
  for (let i = 0; i < combined.length; i++) {
    hash = ((hash << 5) + hash + combined.charCodeAt(i)) | 0;
  }
  return `${Math.abs(hash).toString(36)}_${q.length}`;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationReadable(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '0%';
  return `${Math.round(value * 10) / 10}%`;
}

export function estimateFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function compressImageFile(
  file: File,
  maxDimension = 1400,
  quality = 0.84
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number; name: string }> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const mime = allowed.includes(file.type) ? file.type : 'image/png';

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  // Skip re-encoding small GIFs or SVGs to preserve animation/crispness
  if (mime === 'image/gif' || file.size < 180 * 1024) {
    return {
      dataUrl: rawDataUrl,
      mimeType: mime,
      sizeBytes: file.size,
      name: file.name || 'image.png',
    };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = rawDataUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: rawDataUrl, mimeType: mime, sizeBytes: file.size, name: file.name || 'image.png' };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const outMime = mime === 'image/png' ? 'image/webp' : 'image/jpeg';
    const compressedUrl = canvas.toDataURL(outMime, quality);
    const approxBytes = Math.round((compressedUrl.length * 3) / 4);

    if (approxBytes >= file.size) {
      return { dataUrl: rawDataUrl, mimeType: mime, sizeBytes: file.size, name: file.name || 'image.png' };
    }

    return {
      dataUrl: compressedUrl,
      mimeType: outMime,
      sizeBytes: approxBytes,
      name: file.name || 'screenshot.webp',
    };
  } catch {
    return { dataUrl: rawDataUrl, mimeType: mime, sizeBytes: file.size, name: file.name || 'image.png' };
  }
}
