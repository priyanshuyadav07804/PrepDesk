'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  ScanText,
  Crop,
  Upload,
  ClipboardPaste,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Plus,
  ArrowDownToLine,
  CheckCircle2,
  Maximize2,
  Check,
} from 'lucide-react';
import {
  runQuestionAndOptionsOcr,
  type OcrLanguage,
  type OcrProgressUpdate,
} from '@/lib/options-ocr-client';
import {
  MULTI_CROP_SLOTS,
  getDefaultMultiCropRects,
  revokeCroppedEntryUrl,
  type CroppedImageEntry,
  type MultiCropSlotId,
  type PercentCropRect,
} from '@/lib/image-crop';
import type { PendingImageData } from '@/components/ImageUploadField';
import { FullScreenMultiCropModal } from '@/components/FullScreenMultiCropModal';
import { OPTION_KEYS, type OptionKey } from '@/lib/types';

export type SidebarImportMode = 'ocr' | 'crop';

export interface ImportedQuestionPayload {
  questionText: string;
  options: string[];
  correctAnswer: OptionKey;
}

export interface ImportedImagesPayload {
  questionImage: PendingImageData | null;
  optionImages: (PendingImageData | null)[];
  includeOcrText: boolean;
  ocrQuestionText: string;
  ocrOptions: string[];
  correctAnswer: OptionKey;
}

interface QuestionOcrSidebarProps {
  open: boolean;
  initialCorrectAnswer?: OptionKey;
  onClose: () => void;
  onImport: (payload: ImportedQuestionPayload) => void;
  onImportImages: (payload: ImportedImagesPayload) => void;
  onError?: (msg: string) => void;
}

function getOptionLabel(index: number): string {
  if (index < 26) return String.fromCharCode(65 + index);
  return String(index + 1);
}

function createEmptyCroppedEntries(): Record<MultiCropSlotId, CroppedImageEntry | null> {
  return {
    question: null,
    A: null,
    B: null,
    C: null,
    D: null,
  };
}

function slotShortTitle(slotId: MultiCropSlotId): string {
  return slotId === 'question' ? 'Question' : `Option ${slotId}`;
}

export function QuestionOcrSidebar({
  open,
  initialCorrectAnswer = 'A',
  onClose,
  onImport,
  onImportImages,
  onError,
}: QuestionOcrSidebarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);
  const allCroppedUrlsRef = useRef<Set<string>>(new Set());
  const transferredUrlsRef = useRef<Set<string>>(new Set());

  // Mode, full-screen modal, & shared source image
  const [mode, setMode] = useState<SidebarImportMode>('ocr');
  const [fullScreenCropOpen, setFullScreenCropOpen] = useState(false);
  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [dragging, setDragging] = useState(false);

  // OCR state
  const [language, setLanguage] = useState<OcrLanguage>('eng+hin');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<OcrProgressUpdate | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [hasExtracted, setHasExtracted] = useState(false);
  const [questionText, setQuestionText] = useState('');
  const [extractedOptions, setExtractedOptions] = useState<string[]>([]);

  // Independent 5-box multi-crop state
  const [cropRects, setCropRects] = useState<Record<MultiCropSlotId, PercentCropRect>>(() =>
    getDefaultMultiCropRects('vertical')
  );
  const [croppedEntries, setCroppedEntries] = useState<
    Record<MultiCropSlotId, CroppedImageEntry | null>
  >(() => createEmptyCroppedEntries());
  const [includeOcrText, setIncludeOcrText] = useState(true);
  const [selectedCorrectAnswer, setSelectedCorrectAnswer] =
    useState<OptionKey>(initialCorrectAnswer);
  const [wasOpen, setWasOpen] = useState(open);

  // Sync sidebar correct option with main form when sidebar transitions open
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSelectedCorrectAnswer(initialCorrectAnswer);
    }
  }

  const trackCroppedUrl = useCallback((entry: CroppedImageEntry) => {
    if (entry.objectUrl && entry.objectUrl.startsWith('blob:')) {
      allCroppedUrlsRef.current.add(entry.objectUrl);
    }
  }, []);

  const safeRevokeCroppedEntry = useCallback((entry: CroppedImageEntry | null | undefined) => {
    if (!entry?.objectUrl) return;
    if (transferredUrlsRef.current.has(entry.objectUrl)) return;
    revokeCroppedEntryUrl(entry);
    allCroppedUrlsRef.current.delete(entry.objectUrl);
  }, []);

  const revokePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  const clearAllCroppedEntries = useCallback(() => {
    setCroppedEntries((prev) => {
      for (const slotId of MULTI_CROP_SLOTS) {
        safeRevokeCroppedEntry(prev[slotId]);
      }
      return createEmptyCroppedEntries();
    });
    setCropRects(getDefaultMultiCropRects('vertical'));
  }, [safeRevokeCroppedEntry]);

  const handleSaveCroppedEntry = useCallback(
    (slotId: MultiCropSlotId, entry: CroppedImageEntry | null) => {
      if (entry) {
        trackCroppedUrl(entry);
      }
      setCroppedEntries((prev) => {
        if (prev[slotId] && prev[slotId]?.objectUrl !== entry?.objectUrl) {
          safeRevokeCroppedEntry(prev[slotId]);
        }
        return {
          ...prev,
          [slotId]: entry,
        };
      });
    },
    [safeRevokeCroppedEntry, trackCroppedUrl]
  );

  // Revoke un-transferred blob URLs and preview URL on unmount
  useEffect(() => {
    const allCroppedUrls = allCroppedUrlsRef.current;
    const transferredUrls = transferredUrlsRef.current;
    return () => {
      runIdRef.current += 1;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      allCroppedUrls.forEach((url) => {
        if (!transferredUrls.has(url)) {
          URL.revokeObjectURL(url);
        }
      });
      allCroppedUrls.clear();
    };
  }, []);

  const executeOcr = useCallback(
    async (file: File, lang: OcrLanguage) => {
      const runId = ++runIdRef.current;
      setProcessing(true);
      setErrorMsg(null);
      setWarningMsg(null);
      setHasExtracted(false);
      setProgress({ status: 'Preparing screenshot...', progress: 2 });

      try {
        const result = await runQuestionAndOptionsOcr(file, lang, (update) => {
          if (runId !== runIdRef.current) return;
          setProgress(update);
        });

        if (runId !== runIdRef.current) return;

        setQuestionText(result.questionText);
        setExtractedOptions(result.options);
        setWarningMsg(result.warning);
        setHasExtracted(true);
        setProgress(null);

        if (!result.questionText && result.options.length === 0) {
          setErrorMsg(
            result.warning ||
              'No readable text was found in this screenshot. Try a clearer crop, retry OCR, or switch to Crop Images Manually.'
          );
        }
      } catch (err) {
        if (runId !== runIdRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to extract text from screenshot. Please retry.';
        setErrorMsg(msg);
        setProgress(null);
        onError?.(msg);
      } finally {
        if (runId === runIdRef.current) {
          setProcessing(false);
        }
      }
    },
    [onError]
  );

  const handleFile = useCallback(
    (file: File) => {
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

      runIdRef.current += 1;
      setProcessing(false);
      setProgress(null);
      setErrorMsg(null);
      setWarningMsg(null);
      setHasExtracted(false);
      setQuestionText('');
      setExtractedOptions([]);
      clearAllCroppedEntries();

      revokePreview();
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;
      setCurrentFile(file);
      setPreviewUrl(nextUrl);
      setFileName(file.name || 'question-screenshot.png');

      if (mode === 'ocr' && !fullScreenCropOpen) {
        void executeOcr(file, language);
      }
    },
    [clearAllCroppedEntries, executeOcr, fullScreenCropOpen, language, mode, onError, revokePreview]
  );

  // Close on Escape (full-screen cropper first) and allow global Ctrl+V image pasting
  useEffect(() => {
    if (!open && !fullScreenCropOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullScreenCropOpen) {
          setFullScreenCropOpen(false);
        } else {
          onClose();
        }
      }
    };

    const handleWindowPaste = (e: ClipboardEvent) => {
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

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handleWindowPaste);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('paste', handleWindowPaste);
    };
  }, [open, fullScreenCropOpen, onClose, handleFile]);

  const handleModeChange = (nextMode: SidebarImportMode) => {
    setMode(nextMode);
    if (nextMode === 'crop') {
      setFullScreenCropOpen(true);
      return;
    }
    if (
      nextMode === 'ocr' &&
      currentFile &&
      !hasExtracted &&
      !processing &&
      !errorMsg &&
      !questionText.trim() &&
      extractedOptions.length === 0
    ) {
      void executeOcr(currentFile, language);
    }
  };

  const handleLanguageChange = (nextLang: OcrLanguage) => {
    setLanguage(nextLang);
    if (currentFile) {
      void executeOcr(currentFile, nextLang);
    }
  };

  const handleRemoveScreenshot = () => {
    runIdRef.current += 1;
    setCurrentFile(null);
    revokePreview();
    setPreviewUrl(null);
    setFileName('');
    setProcessing(false);
    setProgress(null);
    setErrorMsg(null);
    setWarningMsg(null);
    setHasExtracted(false);
    setQuestionText('');
    setExtractedOptions([]);
    clearAllCroppedEntries();
  };

  const handleClipboardButton = async () => {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      onError?.('Press Ctrl+V / Cmd+V anywhere to paste a screenshot.');
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const file = new File([blob], 'pasted-question.png', { type: imageType });
          handleFile(file);
          return;
        }
      }
      onError?.('No image found on clipboard. Copy a screenshot first, then press Ctrl+V.');
    } catch {
      onError?.('Press Ctrl+V / Cmd+V anywhere to paste a screenshot.');
    }
  };

  const handleOptionChange = (index: number, value: string) => {
    setExtractedOptions((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const handleRemoveOption = (index: number) => {
    setExtractedOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddOption = () => {
    setExtractedOptions((prev) => [...prev, '']);
  };

  const hasOcrText =
    questionText.trim().length > 0 || extractedOptions.some((o) => o.trim().length > 0);
  const totalCroppedImages = MULTI_CROP_SLOTS.filter((s) => Boolean(croppedEntries[s])).length;

  const canTransferOcr = !processing && hasOcrText;
  const canTransferImages = totalCroppedImages > 0 || (includeOcrText && hasOcrText);

  const handleTransferOcr = () => {
    if (!canTransferOcr) return;
    onImport({
      questionText: questionText.trim(),
      options: extractedOptions.map((o) => o.trim()),
      correctAnswer: selectedCorrectAnswer,
    });
    onClose();
  };

  const handleTransferImages = () => {
    if (!canTransferImages) return;

    // Protect all transferred blob: URLs so close/unmount never revokes them
    for (const slotId of MULTI_CROP_SLOTS) {
      const entry = croppedEntries[slotId];
      if (entry?.objectUrl) {
        transferredUrlsRef.current.add(entry.objectUrl);
      }
    }

    onImportImages({
      questionImage: croppedEntries.question,
      optionImages: [
        croppedEntries.A,
        croppedEntries.B,
        croppedEntries.C,
        croppedEntries.D,
      ],
      includeOcrText: includeOcrText && hasOcrText,
      ocrQuestionText: questionText.trim(),
      ocrOptions: extractedOptions.map((o) => o.trim()),
      correctAnswer: selectedCorrectAnswer,
    });

    setFullScreenCropOpen(false);
    onClose();
  };

  const handleCloseSidebar = () => {
    setFullScreenCropOpen(false);
    onClose();
  };

  return (
    <>
      <AnimatePresence>
        {open && !fullScreenCropOpen && (
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="question-ocr-sidebar-title"
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={handleCloseSidebar}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />

            {/* Sliding Right-Side Drawer */}
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-full sm:w-[460px] lg:w-[520px] flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4 shrink-0">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                    {mode === 'crop' ? (
                      <Crop className="h-4.5 w-4.5" />
                    ) : (
                      <ScanText className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="question-ocr-sidebar-title"
                      className="text-base font-semibold text-slate-900 dark:text-white leading-tight"
                    >
                      Import Question from Screenshot
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Extract text with OCR, crop all 5 images at once, or combine both.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseSidebar}
                  aria-label="Close OCR import sidebar"
                  className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Two-Tab Mode Switcher */}
              <div className="border-b border-slate-200 dark:border-slate-800 px-5 pt-3 pb-0 shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
                <div className="flex items-center gap-2" role="tablist" aria-label="Import modes">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'ocr'}
                    onClick={() => handleModeChange('ocr')}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'ocr'
                        ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <ScanText className="h-3.5 w-3.5" />
                    Extract Text (OCR)
                    {hasOcrText && (
                      <span className="ml-0.5 inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'crop'}
                    onClick={() => handleModeChange('crop')}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'crop'
                        ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop Image Manually
                    {totalCroppedImages > 0 && (
                      <span className="ml-0.5 inline-flex items-center justify-center rounded-full bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                        {totalCroppedImages}/5
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Hidden Upload Input */}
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

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto clean-scroll px-5 py-4 space-y-5">
                {mode === 'crop' ? (
                  /* ================= CROP SUMMARY LAUNCHER ================= */
                  <div className="space-y-4">
                    <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30 p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                          <Maximize2 className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Full-Screen Multi-Crop Mode
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            Position all 5 crop boxes (Question, Options A–D) simultaneously on the
                            original screenshot with live previews on the right.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFullScreenCropOpen(true)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                      >
                        <Maximize2 className="h-4 w-4" />
                        Open Full-Screen Multi-Crop Editor
                      </button>
                    </div>

                    {totalCroppedImages > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Confirmed Crops ({totalCroppedImages} / 5)
                        </h4>
                        <div className="grid grid-cols-2 gap-2">
                          {MULTI_CROP_SLOTS.map((slotId) => {
                            const entry = croppedEntries[slotId];
                            return (
                              <div
                                key={slotId}
                                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-2 space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-[11px] font-semibold">
                                  <span className="text-slate-700 dark:text-slate-200">
                                    {slotShortTitle(slotId)}
                                  </span>
                                  {entry ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  ) : (
                                    <span className="text-[10px] font-normal text-slate-400">
                                      Empty
                                    </span>
                                  )}
                                </div>
                                {entry && (
                                  <div className="overflow-hidden rounded border border-slate-200 dark:border-slate-700 bg-white p-1 flex items-center justify-center">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={entry.objectUrl}
                                      alt={`${slotShortTitle(slotId)} preview`}
                                      className="max-h-16 w-auto max-w-full object-contain"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* ================= OCR MODE (UNCHANGED) ================= */
                  <>
                    {/* Top Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <label
                          htmlFor="sidebar-ocr-lang"
                          className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                        >
                          OCR Language
                        </label>
                        <select
                          id="sidebar-ocr-lang"
                          value={language}
                          disabled={processing}
                          onChange={(e) => handleLanguageChange(e.target.value as OcrLanguage)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 cursor-pointer"
                        >
                          <option value="eng+hin">English + Hindi</option>
                          <option value="eng">English / Numbers</option>
                          <option value="hin">Hindi</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {previewUrl && (
                          <button
                            type="button"
                            disabled={processing}
                            onClick={() => inputRef.current?.click()}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Replace
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => void handleClipboardButton()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <ClipboardPaste className="h-3.5 w-3.5" />
                          Paste Screenshot
                        </button>
                      </div>
                    </div>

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
                        className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                          dragging
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 hover:border-blue-400 dark:hover:border-blue-600'
                        }`}
                      >
                        <Upload className="h-6 w-6 text-slate-400 dark:text-slate-500" />
                        <p className="mt-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                          Upload or drop a question screenshot
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                          Or press{' '}
                          <kbd className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-1 py-0.5 font-mono text-[10px]">
                            Ctrl+V
                          </kbd>{' '}
                          anywhere in this panel after copying from Snipping Tool.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2.5">
                          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={previewUrl}
                              alt="Uploaded question screenshot preview"
                              className="block max-h-48 w-auto max-w-full object-contain"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-600 dark:text-slate-400">
                              {fileName}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={processing || !currentFile}
                                onClick={() => {
                                  if (currentFile) void executeOcr(currentFile, language);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Retry OCR
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMode('crop');
                                  setFullScreenCropOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/70 transition-colors cursor-pointer"
                              >
                                <Crop className="h-3 w-3" />
                                Multi-Crop
                              </button>
                              <button
                                type="button"
                                onClick={handleRemoveScreenshot}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* OCR Loading State */}
                        {processing && progress && (
                          <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-medium text-blue-800 dark:text-blue-200">
                              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                              <span className="truncate">{progress.status}</span>
                              <span className="ml-auto font-mono tabular-nums shrink-0">
                                {progress.progress}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-200/70 dark:bg-blue-900/60">
                              <div
                                className="h-full rounded-full bg-blue-600 transition-all duration-200"
                                style={{
                                  width: `${Math.max(4, Math.min(100, progress.progress))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Error Banner */}
                        {!processing && errorMsg && (
                          <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
                            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <p>{errorMsg}</p>
                              <div className="flex flex-wrap items-center gap-3">
                                {currentFile && (
                                  <button
                                    type="button"
                                    onClick={() => void executeOcr(currentFile, language)}
                                    className="inline-flex items-center gap-1 font-semibold underline hover:no-underline cursor-pointer"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    Retry OCR
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMode('crop');
                                    setFullScreenCropOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 font-semibold underline hover:no-underline cursor-pointer"
                                >
                                  <Crop className="h-3 w-3" />
                                  Crop Image Manually
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Warning Banner */}
                        {!processing && !errorMsg && warningMsg && (
                          <div className="flex items-start gap-2 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                            <span>{warningMsg}</span>
                          </div>
                        )}

                        {/* Success Notice */}
                        {!processing && !errorMsg && hasExtracted && !warningMsg && (
                          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                            <span>
                              Extracted question and {extractedOptions.length} option
                              {extractedOptions.length === 1 ? '' : 's'}. Review or edit below, or
                              open <strong>Crop Image Manually</strong> to crop diagrams.
                            </span>
                          </div>
                        )}

                        {/* Prompt to run OCR if uploaded in crop mode first */}
                        {!processing && !hasExtracted && !errorMsg && !hasOcrText && (
                          <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 p-4 text-center space-y-2.5">
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              Screenshot loaded. Run OCR to extract question and options text.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                if (currentFile) void executeOcr(currentFile, language);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                            >
                              <ScanText className="h-3.5 w-3.5" />
                              Run OCR Now
                            </button>
                          </div>
                        )}

                        {/* Extracted Question & Options Editors */}
                        {(hasExtracted || questionText.length > 0 || extractedOptions.length > 0) &&
                          !processing && (
                            <div className="space-y-4 pt-1">
                              <div className="space-y-1.5">
                                <label
                                  htmlFor="sidebar-extracted-question"
                                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                                >
                                  Question
                                </label>
                                <textarea
                                  id="sidebar-extracted-question"
                                  rows={4}
                                  value={questionText}
                                  onChange={(e) => setQuestionText(e.target.value)}
                                  placeholder="Extracted question text will appear here..."
                                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-y"
                                />
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                    Options ({extractedOptions.length})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={handleAddOption}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add Option
                                  </button>
                                </div>

                                {extractedOptions.length === 0 ? (
                                  <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                                    No options detected yet. Click <strong>Add Option</strong> to
                                    enter options manually.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {extractedOptions.map((opt, idx) => {
                                      const label = getOptionLabel(idx);
                                      const isOptionKey = idx < 4;
                                      const optKey = isOptionKey ? OPTION_KEYS[idx] : null;
                                      const isCorrect =
                                        optKey !== null && selectedCorrectAnswer === optKey;
                                      return (
                                        <div
                                          key={idx}
                                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors ${
                                            isCorrect
                                              ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/25'
                                              : 'border-transparent'
                                          }`}
                                        >
                                          <span
                                            className={`w-6 shrink-0 text-center font-mono text-xs font-semibold ${
                                              isCorrect
                                                ? 'text-blue-700 dark:text-blue-300'
                                                : 'text-slate-600 dark:text-slate-300'
                                            }`}
                                          >
                                            {label}.
                                          </span>
                                          <input
                                            type="text"
                                            value={opt}
                                            onChange={(e) =>
                                              handleOptionChange(idx, e.target.value)
                                            }
                                            placeholder={`Option ${label}`}
                                            aria-label={`Option ${label}`}
                                            className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveOption(idx)}
                                            aria-label={`Remove option ${label}`}
                                            title={`Remove option ${label}`}
                                            className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {extractedOptions.length > 4 && (
                                  <p className="rounded-md border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                                    The main question form holds 4 options (A–D). Only the first 4
                                    options will be transferred unless you remove or combine extra
                                    options above.
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                      </>
                    )}
                  </>
                )}
              </div>

              {/* Footer Action */}
              <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 px-5 py-4 shrink-0 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    Correct Option
                  </span>
                  <div
                    className="inline-flex items-center gap-1.5"
                    role="radiogroup"
                    aria-label="Select correct option in sidebar"
                  >
                    {OPTION_KEYS.map((key) => {
                      const isSelected = selectedCorrectAnswer === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setSelectedCorrectAnswer(key)}
                          className={`h-8 w-9 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400'
                          }`}
                        >
                          {key}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {mode === 'ocr' ? (
                  <button
                    type="button"
                    disabled={!canTransferOcr}
                    onClick={handleTransferOcr}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowDownToLine className="h-4 w-4" />
                    Add to Question Form
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canTransferImages}
                    onClick={handleTransferImages}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowDownToLine className="h-4 w-4" />
                    Add to Original Question Form
                  </button>
                )}
                <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                  Passes Option {selectedCorrectAnswer} as correct — preserves your topic/subtopic
                  and does not save automatically.
                </p>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Full-Screen 70/30 Multi-Crop Editor (5 Simultaneous Boxes) */}
      <FullScreenMultiCropModal
        open={open && fullScreenCropOpen}
        previewUrl={previewUrl}
        fileName={fileName}
        rects={cropRects}
        onRectsChange={setCropRects}
        croppedEntries={croppedEntries}
        onSaveCroppedEntry={handleSaveCroppedEntry}
        hasOcrText={hasOcrText}
        includeOcrText={includeOcrText}
        onIncludeOcrTextChange={setIncludeOcrText}
        ocrQuestionText={questionText}
        ocrOptions={extractedOptions}
        onUploadFile={handleFile}
        onPasteButton={() => void handleClipboardButton()}
        onRemoveScreenshot={handleRemoveScreenshot}
        onClose={() => setFullScreenCropOpen(false)}
        onTransferToForm={handleTransferImages}
        selectedCorrectAnswer={selectedCorrectAnswer}
        onCorrectAnswerChange={setSelectedCorrectAnswer}
        onError={onError}
      />
    </>
  );
}
