'use client';

import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, ClipboardPaste, Loader2 } from 'lucide-react';
import { compressImageFile, estimateFileSize } from '@/lib/sanitize';

export interface PendingImageData {
  remoteUrl?: string; // existing Supabase Storage public URL
  dataUrl: string; // preview URL (data URL or remote URL)
  file?: File; // compressed file ready to upload to Supabase Storage
  mimeType: string;
  sizeBytes: number;
  name?: string;
}

export async function dataUrlToFile(
  dataUrl: string,
  filename: string,
  mimeType: string
): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: mimeType || blob.type || 'image/webp' });
}

interface ImageUploadFieldProps {
  label: string;
  hint?: string;
  value: PendingImageData | null;
  onChange: (next: PendingImageData | null) => void;
  onError?: (msg: string) => void;
}

export function ImageUploadField({
  label,
  hint = 'PNG, JPG, WebP, or GIF (max 10 MB). Upload, drag & drop, or paste a screenshot (Ctrl+V).',
  value,
  onChange,
  onError,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);

  const processFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onError?.('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onError?.('Image exceeds the 10 MB upload limit.');
      return;
    }
    setProcessing(true);
    try {
      const compressed = await compressImageFile(file);
      const uploadFile = await dataUrlToFile(
        compressed.dataUrl,
        compressed.name || 'image.webp',
        compressed.mimeType
      );
      onChange({
        dataUrl: compressed.dataUrl,
        file: uploadFile,
        mimeType: compressed.mimeType,
        sizeBytes: uploadFile.size || compressed.sizeBytes,
        name: compressed.name,
      });
    } catch {
      onError?.('Could not process the selected image. Try another file.');
    } finally {
      setProcessing(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void processFile(file);
          return;
        }
      }
    }
  };

  const handleClipboardButton = async () => {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      onError?.('Press Ctrl+V / Cmd+V inside the upload box to paste a screenshot.');
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const file = new File([blob], 'pasted-screenshot.png', { type: imageType });
          await processFile(file);
          return;
        }
      }
      onError?.('No image found on clipboard. Take a screenshot first, then paste.');
    } catch {
      onError?.('Press Ctrl+V / Cmd+V inside the upload box to paste a screenshot.');
    }
  };

  const previewSrc = value?.remoteUrl || value?.dataUrl || '';

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
        {!value && (
          <button
            type="button"
            onClick={handleClipboardButton}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors whitespace-nowrap shrink-0"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Paste Screenshot
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void processFile(file);
          e.target.value = '';
        }}
      />

      {value ? (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative overflow-hidden rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewSrc}
                alt={value.name || label}
                referrerPolicy="no-referrer"
                className="block max-h-40 w-auto max-w-full object-contain"
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                {value.name || 'Attached image'}
              </p>
              <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {value.remoteUrl && !value.file
                  ? 'Stored in Supabase Storage'
                  : `${estimateFileSize(value.sizeBytes)} · ${value.mimeType.replace('image/', '').toUpperCase()}`}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Replace Image
                </button>
                <button
                  type="button"
                  onClick={() => onChange(null)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          tabIndex={0}
          onPaste={handlePaste}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-4 text-center cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
            dragging
              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 hover:border-blue-400 dark:hover:border-blue-600'
          }`}
        >
          {processing ? (
            <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
          ) : (
            <ImagePlus className="h-5 w-5 text-slate-400 dark:text-slate-500" />
          )}
          <p className="mt-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            {processing ? 'Optimizing image...' : 'Click to upload or drop an image'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-md">{hint}</p>
        </div>
      )}
    </div>
  );
}
