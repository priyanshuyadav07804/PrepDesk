'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  ArrowLeft,
  ArrowDownToLine,
  Upload,
  ClipboardPaste,
  Trash2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Check,
  CheckCheck,
  Crop,
  Loader2,
  AlertTriangle,
  LayoutGrid,
  Rows3,
  Move,
} from 'lucide-react';
import {
  MULTI_CROP_SLOTS,
  applyMultiCropDelta,
  cropImageToPendingData,
  getDefaultMultiCropRects,
  rectsMatch,
  type CroppedImageEntry,
  type MultiCropPreset,
  type MultiCropSlotId,
  type PercentCropRect,
  type ResizeHandle,
} from '@/lib/image-crop';
import { OPTION_KEYS, type OptionKey } from '@/lib/types';

interface SlotVisualMeta {
  id: MultiCropSlotId;
  shortLabel: string;
  title: string;
  confirmLabel: string;
  filename: string;
  borderClass: string;
  activeRingClass: string;
  badgeClass: string;
  fillClass: string;
  handleBgClass: string;
  buttonIdleClass: string;
  buttonConfirmedClass: string;
  pillClass: string;
}

const SLOT_META: Record<MultiCropSlotId, SlotVisualMeta> = {
  question: {
    id: 'question',
    shortLabel: 'QUESTION',
    title: 'Question Preview',
    confirmLabel: 'Confirm Question Crop',
    filename: 'cropped-question.png',
    borderClass: 'border-blue-600',
    activeRingClass: 'ring-2 ring-blue-500/70',
    badgeClass: 'bg-blue-600 text-white',
    fillClass: 'bg-blue-500/12',
    handleBgClass: 'bg-blue-600',
    buttonIdleClass:
      'border-blue-200 dark:border-blue-900/70 bg-blue-50/80 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/70',
    buttonConfirmedClass:
      'border-blue-600 bg-blue-600 text-white hover:bg-blue-700',
    pillClass: 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300',
  },
  A: {
    id: 'A',
    shortLabel: 'OPTION A',
    title: 'Option A Preview',
    confirmLabel: 'Confirm Option A Crop',
    filename: 'cropped-option-a.png',
    borderClass: 'border-emerald-600',
    activeRingClass: 'ring-2 ring-emerald-500/70',
    badgeClass: 'bg-emerald-600 text-white',
    fillClass: 'bg-emerald-500/12',
    handleBgClass: 'bg-emerald-600',
    buttonIdleClass:
      'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-950/70',
    buttonConfirmedClass:
      'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700',
    pillClass: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300',
  },
  B: {
    id: 'B',
    shortLabel: 'OPTION B',
    title: 'Option B Preview',
    confirmLabel: 'Confirm Option B Crop',
    filename: 'cropped-option-b.png',
    borderClass: 'border-amber-600',
    activeRingClass: 'ring-2 ring-amber-500/70',
    badgeClass: 'bg-amber-600 text-white',
    fillClass: 'bg-amber-500/12',
    handleBgClass: 'bg-amber-600',
    buttonIdleClass:
      'border-amber-200 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/70',
    buttonConfirmedClass:
      'border-amber-600 bg-amber-600 text-white hover:bg-amber-700',
    pillClass: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300',
  },
  C: {
    id: 'C',
    shortLabel: 'OPTION C',
    title: 'Option C Preview',
    confirmLabel: 'Confirm Option C Crop',
    filename: 'cropped-option-c.png',
    borderClass: 'border-violet-600',
    activeRingClass: 'ring-2 ring-violet-500/70',
    badgeClass: 'bg-violet-600 text-white',
    fillClass: 'bg-violet-500/12',
    handleBgClass: 'bg-violet-600',
    buttonIdleClass:
      'border-violet-200 dark:border-violet-900/70 bg-violet-50/80 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 hover:bg-violet-100 dark:hover:bg-violet-950/70',
    buttonConfirmedClass:
      'border-violet-600 bg-violet-600 text-white hover:bg-violet-700',
    pillClass: 'bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300',
  },
  D: {
    id: 'D',
    shortLabel: 'OPTION D',
    title: 'Option D Preview',
    confirmLabel: 'Confirm Option D Crop',
    filename: 'cropped-option-d.png',
    borderClass: 'border-rose-600',
    activeRingClass: 'ring-2 ring-rose-500/70',
    badgeClass: 'bg-rose-600 text-white',
    fillClass: 'bg-rose-500/12',
    handleBgClass: 'bg-rose-600',
    buttonIdleClass:
      'border-rose-200 dark:border-rose-900/70 bg-rose-50/80 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-950/70',
    buttonConfirmedClass:
      'border-rose-600 bg-rose-600 text-white hover:bg-rose-700',
    pillClass: 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300',
  },
};

const RESIZE_HANDLES: {
  handle: Exclude<ResizeHandle, 'move'>;
  className: string;
}[] = [
  { handle: 'nw', className: '-top-1.5 -left-1.5 h-3 w-3 cursor-nwse-resize rounded-full' },
  { handle: 'ne', className: '-top-1.5 -right-1.5 h-3 w-3 cursor-nesw-resize rounded-full' },
  { handle: 'sw', className: '-bottom-1.5 -left-1.5 h-3 w-3 cursor-nesw-resize rounded-full' },
  { handle: 'se', className: '-bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-full' },
  { handle: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2 h-2.5 w-5 cursor-ns-resize rounded-full' },
  { handle: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2 h-2.5 w-5 cursor-ns-resize rounded-full' },
  { handle: 'w', className: 'top-1/2 -left-1.5 -translate-y-1/2 w-2.5 h-5 cursor-ew-resize rounded-full' },
  { handle: 'e', className: 'top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-5 cursor-ew-resize rounded-full' },
];

const MIN_ZOOM = 50;
const MAX_ZOOM = 300;
const ZOOM_STEP = 25;

interface DragSession {
  slotId: MultiCropSlotId;
  handle: ResizeHandle;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startRect: PercentCropRect;
  stageWidth: number;
  stageHeight: number;
}

export interface FullScreenMultiCropModalProps {
  open: boolean;
  previewUrl: string | null;
  fileName: string;
  rects: Record<MultiCropSlotId, PercentCropRect>;
  onRectsChange: React.Dispatch<React.SetStateAction<Record<MultiCropSlotId, PercentCropRect>>>;
  croppedEntries: Record<MultiCropSlotId, CroppedImageEntry | null>;
  onSaveCroppedEntry: (slotId: MultiCropSlotId, entry: CroppedImageEntry | null) => void;
  hasOcrText: boolean;
  includeOcrText: boolean;
  onIncludeOcrTextChange: (next: boolean) => void;
  ocrQuestionText: string;
  ocrOptions: string[];
  onUploadFile: (file: File) => void;
  onPasteButton: () => void;
  onRemoveScreenshot: () => void;
  onClose: () => void;
  onTransferToForm: () => void;
  selectedCorrectAnswer: OptionKey;
  onCorrectAnswerChange: (key: OptionKey) => void;
  onError?: (msg: string) => void;
}

function formatDimensions(entry: CroppedImageEntry | null): string {
  if (!entry || !entry.width || !entry.height) return '';
  return `${entry.width} × ${entry.height} px`;
}

export function FullScreenMultiCropModal({
  open,
  previewUrl,
  fileName,
  rects,
  onRectsChange,
  croppedEntries,
  onSaveCroppedEntry,
  hasOcrText,
  includeOcrText,
  onIncludeOcrTextChange,
  ocrQuestionText,
  ocrOptions,
  onUploadFile,
  onPasteButton,
  onRemoveScreenshot,
  onClose,
  onTransferToForm,
  selectedCorrectAnswer,
  onCorrectAnswerChange,
  onError,
}: FullScreenMultiCropModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const boxRefs = useRef<Partial<Record<MultiCropSlotId, HTMLDivElement | null>>>({});
  const dragSessionRef = useRef<DragSession | null>(null);

  const [preset, setPreset] = useState<MultiCropPreset>('vertical');
  const [activeSlot, setActiveSlot] = useState<MultiCropSlotId>('question');
  const [zoom, setZoom] = useState<number>(100);
  const [draggingFile, setDraggingFile] = useState(false);
  const [busySlots, setBusySlots] = useState<Partial<Record<MultiCropSlotId, boolean>>>({});
  const [confirmingAll, setConfirmingAll] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);
  const [lastActionNote, setLastActionNote] = useState<string | null>(null);

  // Lock background page scroll while full-screen modal is mounted/open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const session = dragSessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;
      e.preventDefault();

      const dxPx = e.clientX - session.startClientX;
      const dyPx = e.clientY - session.startClientY;
      const dxPct = (dxPx / Math.max(1, session.stageWidth)) * 100;
      const dyPct = (dyPx / Math.max(1, session.stageHeight)) * 100;

      const updated = applyMultiCropDelta(session.startRect, session.handle, dxPct, dyPct);
      onRectsChange((prev) => ({
        ...prev,
        [session.slotId]: updated,
      }));
    },
    [onRectsChange]
  );

  const endDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore capture release errors
      }
    }
    dragSessionRef.current = null;
  }, []);

  const startDrag = useCallback(
    (
      e: React.PointerEvent<HTMLElement>,
      slotId: MultiCropSlotId,
      handle: ResizeHandle
    ) => {
      if (!stageRef.current) return;
      e.stopPropagation();
      e.preventDefault();

      const stageRect = stageRef.current.getBoundingClientRect();
      if (stageRect.width < 1 || stageRect.height < 1) return;

      setActiveSlot(slotId);
      setCropError(null);
      setLastActionNote(null);

      dragSessionRef.current = {
        slotId,
        handle,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startRect: { ...rects[slotId] },
        stageWidth: stageRect.width,
        stageHeight: stageRect.height,
      };

      try {
        stageRef.current.setPointerCapture(e.pointerId);
      } catch {
        // Ignore environments without pointer capture
      }
    },
    [rects]
  );

  const getSlotStatus = (slotId: MultiCropSlotId): 'confirmed' | 'modified' | 'unconfirmed' => {
    const entry = croppedEntries[slotId];
    if (!entry) return 'unconfirmed';
    if (!entry.cropPercent) return 'confirmed';
    return rectsMatch(entry.cropPercent, rects[slotId]) ? 'confirmed' : 'modified';
  };

  const confirmSingleSlot = async (slotId: MultiCropSlotId): Promise<boolean> => {
    const imgEl = imgRef.current;
    if (!imgEl || !previewUrl) {
      setCropError('Upload or paste a screenshot before confirming crops.');
      return false;
    }

    const rect = rects[slotId];
    if (!rect || rect.width < 0.5 || rect.height < 0.5) {
      const msg = `${SLOT_META[slotId].shortLabel} selection is too small. Resize the box first.`;
      setCropError(msg);
      return false;
    }

    setBusySlots((prev) => ({ ...prev, [slotId]: true }));
    setCropError(null);
    setLastActionNote(null);

    try {
      const entry = await cropImageToPendingData(imgEl, rect, SLOT_META[slotId].filename);
      onSaveCroppedEntry(slotId, entry);
      setLastActionNote(`${SLOT_META[slotId].shortLabel} crop confirmed.`);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `Could not crop ${SLOT_META[slotId].shortLabel}.`;
      setCropError(msg);
      onError?.(msg);
      return false;
    } finally {
      setBusySlots((prev) => ({ ...prev, [slotId]: false }));
    }
  };

  const handleConfirmAll = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !previewUrl) {
      setCropError('Upload or paste a screenshot before confirming all crops.');
      return;
    }

    for (const slotId of MULTI_CROP_SLOTS) {
      const r = rects[slotId];
      if (!r || r.width < 0.5 || r.height < 0.5) {
        const msg = `Adjust the ${SLOT_META[slotId].shortLabel} crop box before confirming all crops.`;
        setCropError(msg);
        setActiveSlot(slotId);
        return;
      }
    }

    setConfirmingAll(true);
    setCropError(null);
    setLastActionNote(null);

    try {
      const results = await Promise.all(
        MULTI_CROP_SLOTS.map(async (slotId) => ({
          slotId,
          entry: await cropImageToPendingData(
            imgEl,
            rects[slotId],
            SLOT_META[slotId].filename
          ),
        }))
      );
      for (const { slotId, entry } of results) {
        onSaveCroppedEntry(slotId, entry);
      }
      setLastActionNote('All 5 crops confirmed. Review previews on the right before adding.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to confirm all crops.';
      setCropError(msg);
      onError?.(msg);
    } finally {
      setConfirmingAll(false);
    }
  };

  const handleResetSingleBox = (slotId: MultiCropSlotId) => {
    const defaults = getDefaultMultiCropRects(preset);
    onRectsChange((prev) => ({
      ...prev,
      [slotId]: defaults[slotId],
    }));
    setActiveSlot(slotId);
    setCropError(null);
    setLastActionNote(`Reset ${SLOT_META[slotId].shortLabel} selection box.`);
  };

  const handleApplyPreset = (nextPreset: MultiCropPreset) => {
    setPreset(nextPreset);
    onRectsChange(getDefaultMultiCropRects(nextPreset));
    setCropError(null);
    setLastActionNote(
      nextPreset === 'grid'
        ? 'Arranged boxes in a 2×2 grid layout.'
        : 'Arranged boxes in a vertical stack layout.'
    );
  };

  const handleRecropFocus = (slotId: MultiCropSlotId) => {
    setActiveSlot(slotId);
    setCropError(null);
    const el = boxRefs.current[slotId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }
  };

  const getOcrFallbackForSlot = (slotId: MultiCropSlotId): string => {
    if (!includeOcrText) return '';
    if (slotId === 'question') return ocrQuestionText.trim();
    const idx = ['A', 'B', 'C', 'D'].indexOf(slotId);
    return idx >= 0 ? (ocrOptions[idx] ?? '').trim() : '';
  };

  const confirmedUpToDateCount = MULTI_CROP_SLOTS.filter(
    (s) => getSlotStatus(s) === 'confirmed'
  ).length;
  const anyCroppedExists = MULTI_CROP_SLOTS.some((s) => Boolean(croppedEntries[s]));
  const canTransfer = !confirmingAll && (anyCroppedExists || (includeOcrText && hasOcrText));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[60] flex h-dvh w-screen flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fullscreen-multicrop-title"
        >
          {/* Hidden Upload Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadFile(file);
              e.target.value = '';
            }}
          />

          {/* Top Full-Screen Toolbar */}
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 sm:px-4 py-2.5 shrink-0 shadow-sm">
            {/* Left: Back + Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <Crop className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="fullscreen-multicrop-title"
                    className="truncate text-sm font-semibold leading-tight text-slate-900 dark:text-white"
                  >
                    Crop Image Manually
                  </h2>
                  <p className="hidden md:block truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {previewUrl
                      ? `${fileName || 'Screenshot'} · Adjust all 5 boxes at once`
                      : 'Upload or paste (Ctrl+V) a screenshot to begin'}
                  </p>
                </div>
              </div>
            </div>

            {/* Center: Layout Presets + Zoom Controls */}
            {previewUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('vertical')}
                    title="Arrange boxes vertically"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      preset === 'vertical'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Rows3 className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">Vertical</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('grid')}
                    title="Arrange options in a 2×2 grid"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      preset === 'grid'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">2×2 Grid</span>
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))}
                    disabled={zoom <= MIN_ZOOM}
                    aria-label="Zoom out"
                    className="rounded p-0.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="range"
                    min={MIN_ZOOM}
                    max={MAX_ZOOM}
                    step={5}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    aria-label="Zoom level"
                    className="hidden sm:block w-20 accent-blue-600 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setZoom(100)}
                    title="Reset zoom to 100%"
                    className="min-w-[42px] rounded px-1 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer tabular-nums"
                  >
                    {zoom}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))}
                    disabled={zoom >= MAX_ZOOM}
                    aria-label="Zoom in"
                    className="rounded p-0.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  title="Reset all 5 crop boxes"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span className="hidden lg:inline">Reset Boxes</span>
                </button>
              </div>
            )}

            {/* Right: Replace / Paste / Remove / Close */}
            <div className="flex items-center gap-1.5 shrink-0">
              {previewUrl && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  <span className="hidden sm:inline">Replace</span>
                </button>
              )}
              <button
                type="button"
                onClick={onPasteButton}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50/70 dark:hover:bg-blue-950/30 cursor-pointer"
              >
                <ClipboardPaste className="h-3 w-3" />
                <span className="hidden sm:inline">Paste</span>
              </button>
              {previewUrl && (
                <button
                  type="button"
                  onClick={onRemoveScreenshot}
                  title="Remove screenshot"
                  aria-label="Remove screenshot"
                  className="inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-950 p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close full-screen cropper"
                title="Close (Esc)"
                className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </header>

          {/* Main Two-Panel Full-Screen Body (70% Left / 30% Right) */}
          <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
            {/* LEFT PANEL (70%): Original Image + 5 Simultaneous Crop Boxes + Confirmation Bar */}
            <section className="flex flex-1 min-h-0 lg:w-[70%] lg:flex-none flex-col border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-950">
              {!previewUrl ? (
                /* Empty Screenshot Upload Zone */
                <div className="flex flex-1 items-center justify-center p-6">
                  <div
                    tabIndex={0}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDraggingFile(true);
                    }}
                    onDragLeave={() => setDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingFile(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) onUploadFile(file);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`flex w-full max-w-lg flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors cursor-pointer ${
                      draggingFile
                        ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/30'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600'
                    }`}
                  >
                    <Upload className="h-9 w-9 text-slate-400 dark:text-slate-500" />
                    <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                      Upload or paste a question screenshot
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                      Press{' '}
                      <kbd className="rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-xs">
                        Ctrl+V
                      </kbd>{' '}
                      anywhere in this window, drop an image here, or click to browse. All 5 crop
                      boxes will appear simultaneously.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Scrollable Multi-Crop Stage */}
                  <div className="relative flex-1 min-h-0 overflow-auto clean-scroll p-4 sm:p-6">
                    <div className="mx-auto flex justify-center min-w-full">
                      <div
                        ref={stageRef}
                        onPointerMove={handlePointerMove}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        style={{ width: `${zoom}%` }}
                        className="relative inline-block max-w-none select-none shadow-xl rounded-sm bg-white shrink-0"
                      >
                        {/* Original Screenshot */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          ref={imgRef}
                          src={previewUrl}
                          alt="Original screenshot for simultaneous multi-cropping"
                          draggable={false}
                          className="block w-full h-auto select-none pointer-events-none rounded-sm"
                        />

                        {/* Five Simultaneous Independent Crop Selection Boxes */}
                        {MULTI_CROP_SLOTS.map((slotId, orderIdx) => {
                          const meta = SLOT_META[slotId];
                          const rect = rects[slotId];
                          const isActive = activeSlot === slotId;
                          const status = getSlotStatus(slotId);
                          const labelInsideTop = rect.y < 5.5;

                          return (
                            <div
                              key={slotId}
                              ref={(el) => {
                                boxRefs.current[slotId] = el;
                              }}
                              onPointerDown={(e) => startDrag(e, slotId, 'move')}
                              style={{
                                left: `${rect.x}%`,
                                top: `${rect.y}%`,
                                width: `${rect.width}%`,
                                height: `${rect.height}%`,
                                zIndex: isActive ? 30 : 10 + orderIdx,
                              }}
                              className={`absolute border-2 touch-none cursor-move transition-shadow ${meta.borderClass} ${meta.fillClass} ${
                                isActive ? `${meta.activeRingClass} shadow-lg` : 'hover:shadow-md'
                              }`}
                            >
                              {/* Floating Color-Coded Label Badge */}
                              <div
                                className={`absolute left-0 flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10px] font-bold tracking-wide shadow-sm whitespace-nowrap select-none cursor-move ${meta.badgeClass} ${
                                  labelInsideTop ? 'top-0.5 left-0.5' : '-top-5 left-[-2px]'
                                }`}
                              >
                                <Move className="h-2.5 w-2.5 opacity-80" />
                                {meta.shortLabel}
                                {status === 'confirmed' && <Check className="h-2.5 w-2.5" />}
                                {status === 'modified' && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                                )}
                              </div>

                              {/* 8 Independent Resize Handles (4 corners + 4 edges) */}
                              {RESIZE_HANDLES.map(({ handle, className }) => (
                                <button
                                  key={handle}
                                  type="button"
                                  aria-label={`Resize ${meta.shortLabel} (${handle})`}
                                  onPointerDown={(e) => startDrag(e, slotId, handle)}
                                  className={`absolute ${className} ${meta.handleBgClass} border-2 border-white shadow-sm touch-none focus:outline-none ${
                                    isActive ? 'opacity-100 scale-105' : 'opacity-85 hover:opacity-100'
                                  }`}
                                />
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Status / Hint Strip */}
                  {(cropError || lastActionNote) && (
                    <div className="px-4 pt-2 shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                      {cropError ? (
                        <div className="flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs text-red-700 dark:text-red-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>{cropError}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300">
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span>{lastActionNote}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Sticky Bottom Confirmation Action Bar (5 Individual Buttons + Confirm All) */}
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 sm:px-4 py-3 shrink-0 space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-1.5">
                      {MULTI_CROP_SLOTS.map((slotId) => {
                        const meta = SLOT_META[slotId];
                        const status = getSlotStatus(slotId);
                        const isBusy = Boolean(busySlots[slotId]) || confirmingAll;
                        return (
                          <button
                            key={slotId}
                            type="button"
                            disabled={isBusy}
                            onClick={() => void confirmSingleSlot(slotId)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${
                              status === 'confirmed'
                                ? meta.buttonConfirmedClass
                                : meta.buttonIdleClass
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                            ) : status === 'confirmed' ? (
                              <Check className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <Crop className="h-3 w-3 shrink-0" />
                            )}
                            <span className="truncate">{meta.confirmLabel}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={confirmingAll}
                      onClick={() => void handleConfirmAll()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed shadow-sm"
                    >
                      {confirmingAll ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCheck className="h-4 w-4" />
                      )}
                      Confirm All Crops
                    </button>
                  </div>
                </>
              )}
            </section>

            {/* RIGHT PANEL (30%): Compact Cropped Image Previews & Transfer */}
            <aside className="flex flex-col lg:w-[30%] lg:min-w-[300px] lg:max-w-[460px] lg:flex-none min-h-0 max-h-[45vh] lg:max-h-none bg-white dark:bg-slate-900">
              {/* Preview Panel Header */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3 shrink-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Cropped Previews
                </h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    confirmedUpToDateCount === 5
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {confirmedUpToDateCount} / 5 confirmed
                </span>
              </div>

              {/* Scrollable Preview Cards */}
              <div className="flex-1 min-h-0 overflow-y-auto clean-scroll p-3.5 space-y-2.5">
                {hasOcrText && (
                  <label className="flex items-start gap-2 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeOcrText}
                      onChange={(e) => onIncludeOcrTextChange(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span className="text-[11px] leading-snug text-blue-900 dark:text-blue-200">
                      Also keep extracted OCR text for unconfirmed fields.
                    </span>
                  </label>
                )}

                {MULTI_CROP_SLOTS.map((slotId) => {
                  const meta = SLOT_META[slotId];
                  const entry = croppedEntries[slotId];
                  const status = getSlotStatus(slotId);
                  const ocrFallback = getOcrFallbackForSlot(slotId);
                  const isActive = activeSlot === slotId;

                  return (
                    <div
                      key={slotId}
                      className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                        isActive
                          ? `${meta.borderClass} bg-slate-50/80 dark:bg-slate-950/60`
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide shrink-0 ${meta.pillClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                          {status === 'confirmed' ? (
                            <span className="inline-flex items-center gap-0.5 truncate text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3 w-3 shrink-0" />
                              Confirmed
                            </span>
                          ) : status === 'modified' ? (
                            <span className="truncate text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                              Modified
                            </span>
                          ) : (
                            <span className="truncate text-[10px] font-medium text-slate-400 dark:text-slate-500">
                              Not confirmed
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {previewUrl && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRecropFocus(slotId)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Crop className="h-2.5 w-2.5" />
                                Recrop
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetSingleBox(slotId)}
                                title={`Reset ${meta.shortLabel} box`}
                                aria-label={`Reset ${meta.shortLabel} box`}
                                className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                              </button>
                            </>
                          )}
                          {entry && (
                            <button
                              type="button"
                              onClick={() => onSaveCroppedEntry(slotId, null)}
                              title={`Delete ${meta.shortLabel} preview`}
                              aria-label={`Delete ${meta.shortLabel} preview`}
                              className="rounded border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {entry ? (
                        <div className="space-y-1">
                          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1.5 flex items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={entry.objectUrl}
                              alt={`${meta.title}`}
                              className={`${
                                slotId === 'question' ? 'max-h-28' : 'max-h-20'
                              } w-auto max-w-full object-contain`}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                            <span>
                              {status === 'modified' ? 'Box moved — click Confirm to update' : 'Ready to transfer'}
                            </span>
                            <span>{formatDimensions(entry)}</span>
                          </div>
                        </div>
                      ) : ocrFallback ? (
                        <p className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2">
                          <span className="font-semibold text-blue-600 dark:text-blue-400">OCR: </span>
                          {ocrFallback}
                        </p>
                      ) : (
                        <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-2 py-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                          Not yet confirmed
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Sticky Right Footer: Correct Option + Transfer to Original Question Form */}
              <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 px-4 py-3.5 shrink-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    Correct Option
                  </span>
                  <div
                    className="inline-flex items-center gap-1"
                    role="radiogroup"
                    aria-label="Select correct option"
                  >
                    {OPTION_KEYS.map((key) => {
                      const isSelected = selectedCorrectAnswer === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => onCorrectAnswerChange(key)}
                          className={`h-7 w-8 rounded-md font-mono text-xs font-semibold border transition-colors cursor-pointer ${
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
                <button
                  type="button"
                  disabled={!canTransfer}
                  onClick={onTransferToForm}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed shadow-sm"
                >
                  <ArrowDownToLine className="h-4 w-4" />
                  Add to Original Question Form
                </button>
                <p className="text-center text-[10px] text-slate-500 dark:text-slate-400">
                  Passes Option {selectedCorrectAnswer} as correct. Preserves existing text, topic, and subtopic.
                </p>
              </div>
            </aside>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
