'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ScanText,
  Upload,
  ClipboardPaste,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Trash2,
  Undo2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  runOptionsScreenshotOcr,
  type OcrLanguage,
  type OcrProgressUpdate,
} from '@/lib/options-ocr-client';
import type { ExtractedOptionsResult } from '@/lib/options-ocr';

interface OptionsScreenshotOcrProps {
  onApplyOptions: (
    mapped: { A: string; B: string; C: string; D: string },
    result: ExtractedOptionsResult
  ) => void;
  onUndoApply?: () => void;
  canUndo?: boolean;
  onAppendToOption?: (key: 'A' | 'B' | 'C' | 'D', text: string) => void;
  onError?: (msg: string) => void;
}

export function OptionsScreenshotOcr({
  onApplyOptions,
  onUndoApply,
  canUndo = false,
  onAppendToOption,
  onError,
}: OptionsScreenshotOcrProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [language, setLanguage] = useState<OcrLanguage>('eng+hin');
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<OcrProgressUpdate | null>(null);
  const [result, setResult] = useState<ExtractedOptionsResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showLines, setShowLines] = useState(false);

  const revokePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  };

  // Revoke object URL and cancel active OCR updates on unmount (or key reset)
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const executeOcr = async (file: File, lang: OcrLanguage) => {
    const runId = ++runIdRef.current;
    setProcessing(true);
    setErrorMsg(null);
    setResult(null);
    setProgress({ status: 'Preparing screenshot...', progress: 2 });

    try {
      const extracted = await runOptionsScreenshotOcr(file, lang, (update) => {
        if (runId !== runIdRef.current) return;
        setProgress(update);
      });

      if (runId !== runIdRef.current) return;

      setResult(extracted);
      setProgress(null);

      // Immediately populate the four existing option textboxes (never touching correctAnswer!)
      if (extracted.detectedCount > 0) {
        onApplyOptions(extracted.mapped, extracted);
      } else {
        onError?.(
          extracted.warning ||
            'No readable option text was detected in the screenshot.'
        );
      }
    } catch (err) {
      if (runId !== runIdRef.current) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to read options from screenshot. Try a clearer image.';
      setErrorMsg(msg);
      setProgress(null);
      onError?.(msg);
    } finally {
      if (runId === runIdRef.current) {
        setProcessing(false);
      }
    }
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      const msg = 'Please select a valid image file (PNG, JPG, WebP, or GIF).';
      setErrorMsg(msg);
      onError?.(msg);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      const msg = 'Screenshot exceeds the 10 MB limit.';
      setErrorMsg(msg);
      onError?.(msg);
      return;
    }

    revokePreview();
    const nextUrl = URL.createObjectURL(file);
    previewUrlRef.current = nextUrl;
    setCurrentFile(file);
    setPreviewUrl(nextUrl);
    setFileName(file.name || 'options-screenshot.png');
    setShowLines(false);

    void executeOcr(file, language);
  };

  const handleLanguageChange = (nextLang: OcrLanguage) => {
    setLanguage(nextLang);
    if (currentFile) {
      void executeOcr(currentFile, nextLang);
    }
  };

  const handleClear = () => {
    runIdRef.current += 1;
    setCurrentFile(null);
    revokePreview();
    setPreviewUrl(null);
    setFileName('');
    setProcessing(false);
    setProgress(null);
    setResult(null);
    setErrorMsg(null);
    setShowLines(false);
  };

  const handlePasteEvent = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleFile(file);
          return;
        }
      }
    }
  };

  const handleClipboardButton = async () => {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      onError?.('Click inside the screenshot box and press Ctrl+V / Cmd+V to paste.');
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const file = new File([blob], 'options-screenshot.png', { type: imageType });
          handleFile(file);
          return;
        }
      }
      onError?.('No image found on clipboard. Take a screenshot first, then paste.');
    } catch {
      onError?.('Click inside the screenshot box and press Ctrl+V / Cmd+V to paste.');
    }
  };

  return (
    <div
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
      onPaste={handlePasteEvent}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <ScanText className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
              Options Screenshot OCR
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extracts 4 vertical options automatically (no A/B/C/D labels needed). Radio icons are ignored.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="ocr-lang" className="sr-only">
            OCR Language
          </label>
          <select
            id="ocr-lang"
            value={language}
            disabled={processing}
            onChange={(e) => handleLanguageChange(e.target.value as OcrLanguage)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
          >
            <option value="eng+hin">English + Hindi</option>
            <option value="eng">English / Numbers</option>
            <option value="hin">Hindi</option>
          </select>

          <button
            type="button"
            disabled={processing}
            onClick={() => void handleClipboardButton()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Paste
          </button>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = '';
        }}
      />

      {!previewUrl ? (
        <div
          tabIndex={0}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex flex-col sm:flex-row items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-4 text-center sm:text-left cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
            dragging
              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 hover:border-blue-400 dark:hover:border-blue-600'
          }`}
        >
          <Upload className="h-5 w-5 text-slate-400 dark:text-slate-500 shrink-0" />
          <div className="text-xs text-slate-600 dark:text-slate-400">
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Upload, drag &amp; drop, or paste (Ctrl+V)
            </span>{' '}
            a screenshot of the four options to auto-fill A–D using on-device Tesseract OCR.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="shrink-0 overflow-hidden rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center max-w-full sm:max-w-[200px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Options screenshot preview"
                className="block max-h-32 w-auto max-w-full object-contain"
              />
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                    {fileName}
                  </p>
                  {result && !processing && (
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {result.detectedCount} detected
                    </span>
                  )}
                </div>

                {processing && progress && (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      <span className="truncate">{progress.status}</span>
                      <span className="ml-auto font-mono tabular-nums shrink-0">
                        {progress.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-200"
                        style={{ width: `${Math.max(4, Math.min(100, progress.progress))}%` }}
                      />
                    </div>
                  </div>
                )}

                {!processing && errorMsg && (
                  <div className="flex items-start gap-2 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-2.5 py-2 text-xs text-red-700 dark:text-red-300">
                    <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {!processing && result && !result.warning && (
                  <div className="flex items-start gap-2 rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-2 text-xs text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>
                      Detected 4 options and filled A–D in top-to-bottom order. All fields remain editable, and the correct answer was not changed.
                    </span>
                  </div>
                )}

                {!processing && result && result.warning && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-2.5 py-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>{result.warning}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => inputRef.current?.click()}
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  Replace
                </button>
                <button
                  type="button"
                  disabled={processing || !currentFile}
                  onClick={() => {
                    if (currentFile) void executeOcr(currentFile, language);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" />
                  Re-scan
                </button>
                {canUndo && onUndoApply && !processing && (
                  <button
                    type="button"
                    onClick={onUndoApply}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Undo2 className="h-3 w-3" />
                    Undo Fill
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
                {result && result.lines.length > 0 && !processing && (
                  <button
                    type="button"
                    onClick={() => setShowLines((v) => !v)}
                    className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    {showLines ? (
                      <>
                        Hide Lines
                        <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Raw Lines ({result.lines.length})
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Extra detected options (> 4) for quick manual adjustment */}
          {!processing && result && result.extras.length > 0 && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-2">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Extra detected item{result.extras.length === 1 ? '' : 's'} (not auto-assigned):
              </p>
              <div className="space-y-1.5">
                {result.extras.map((extra, idx) => (
                  <div
                    key={`${idx}-${extra.text.slice(0, 12)}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-amber-200/80 dark:border-amber-800/50 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200 break-words">
                      <span className="font-mono text-slate-400 mr-1.5">#{idx + 5}</span>
                      {extra.text}
                    </span>
                    {onAppendToOption && (
                      <button
                        type="button"
                        onClick={() => onAppendToOption('D', extra.text)}
                        className="shrink-0 self-start sm:self-center rounded border border-amber-300 dark:border-amber-700 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors whitespace-nowrap"
                      >
                        Append to D
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Collapsible raw OCR line coordinates view */}
          {!processing && result && showLines && result.lines.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Detected OCR lines in top-to-bottom order (grouping strategy:{' '}
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {result.strategy}
                </span>
                ):
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {result.lines.map((line, i) => (
                  <div
                    key={`${i}-${Math.round(line.bbox.y0)}`}
                    className="flex items-start justify-between gap-3 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 text-slate-800 dark:text-slate-200 break-words">
                      <span className="font-mono text-slate-400 mr-1.5">L{i + 1}</span>
                      {line.text}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                      y:{Math.round(line.bbox.y0)}–{Math.round(line.bbox.y1)}
                      {line.hadLeadingMarker ? ' · icon stripped' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
