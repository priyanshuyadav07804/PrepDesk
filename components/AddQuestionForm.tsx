'use client';

import React, { useMemo, useState } from 'react';
import {
  Save,
  Eye,
  Trash2,
  RotateCcw,
  Plus,
  AlertCircle,
  CheckCircle2,
  X,
  ArrowLeft,
  ImagePlus,
  FolderOpen,
  Layers,
  ScanText,
} from 'lucide-react';
import {
  OPTION_KEYS,
  type OptionKey,
  type Question,
  type QuestionType,
  type Subtopic,
  type Topic,
} from '@/lib/types';
import {
  compressImageFile,
  computeQuestionHash,
  extractPlainText,
  sanitizeRichHtml,
} from '@/lib/sanitize';
import {
  apiDeleteQuizImage,
  apiUploadQuizImage,
  type SaveQuestionInput,
} from '@/lib/api-client';
import { RichTextEditor } from './RichTextEditor';
import {
  dataUrlToFile,
  ImageUploadField,
  type PendingImageData,
} from './ImageUploadField';
import { SafeRichText } from './SafeRichText';
import { ConfirmDialog } from './ConfirmDialog';
import { OptionsScreenshotOcr } from './OptionsScreenshotOcr';
import {
  QuestionOcrSidebar,
  type ImportedImagesPayload,
  type ImportedQuestionPayload,
} from './QuestionOcrSidebar';

function plainTextToRichHtml(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const lines = escaped
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return '';
  return lines.map((line) => `<p>${line}</p>`).join('');
}

interface AddQuestionFormProps {
  topics: Topic[];
  subtopics: Subtopic[];
  questions: Question[];
  editingQuestion: Question | null;
  defaultTopicId?: string;
  defaultSubtopicId?: string;
  onCreateTopic: (name: string) => Promise<Topic>;
  onCreateSubtopic: (topicId: string, name: string) => Promise<Subtopic>;
  onSaveQuestion: (
    payload: SaveQuestionInput,
    existingId: string | null
  ) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onCancelEdit?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function remotePending(url: string | null | undefined, label: string): PendingImageData | null {
  if (!url) return null;
  return {
    remoteUrl: url,
    dataUrl: url,
    mimeType: 'image/webp',
    sizeBytes: 0,
    name: label,
  };
}

export function AddQuestionForm(props: AddQuestionFormProps) {
  const formKey = props.editingQuestion
    ? `edit-${props.editingQuestion.id}`
    : `new-${props.defaultTopicId || ''}-${props.defaultSubtopicId || ''}`;
  return <AddQuestionFormInner key={formKey} {...props} />;
}

function AddQuestionFormInner({
  topics,
  subtopics,
  questions,
  editingQuestion,
  defaultTopicId,
  defaultSubtopicId,
  onCreateTopic,
  onCreateSubtopic,
  onSaveQuestion,
  onDeleteQuestion,
  onCancelEdit,
  onNotify,
}: AddQuestionFormProps) {
  const initialTopicId = editingQuestion?.topicId || defaultTopicId || topics[0]?.id || '';
  const initialSubtopicId = (() => {
    if (editingQuestion?.subtopicId) return editingQuestion.subtopicId;
    const subs = subtopics.filter((s) => s.topicId === initialTopicId);
    if (defaultSubtopicId && subs.some((s) => s.id === defaultSubtopicId)) {
      return defaultSubtopicId;
    }
    return subs[0]?.id || '';
  })();

  const [questionType, setQuestionType] = useState<QuestionType>(editingQuestion?.type || 'image');
  const [questionHtml, setQuestionHtml] = useState(editingQuestion?.questionText || '');
  const [questionImage, setQuestionImage] = useState<PendingImageData | null>(() =>
    remotePending(editingQuestion?.questionImageUrl, 'Question image')
  );
  const [options, setOptions] = useState<Record<OptionKey, string>>(() =>
    editingQuestion ? { ...editingQuestion.options } : { A: '', B: '', C: '', D: '' }
  );
  const [optionImages, setOptionImages] = useState<Record<OptionKey, PendingImageData | null>>(() => ({
    A: remotePending(editingQuestion?.optionImageUrls?.A, 'Option A image'),
    B: remotePending(editingQuestion?.optionImageUrls?.B, 'Option B image'),
    C: remotePending(editingQuestion?.optionImageUrls?.C, 'Option C image'),
    D: remotePending(editingQuestion?.optionImageUrls?.D, 'Option D image'),
  }));
  const [expandedOptImage, setExpandedOptImage] = useState<OptionKey | null>(() => {
    for (const k of OPTION_KEYS) {
      if (editingQuestion?.optionImageUrls?.[k]) return k;
    }
    return null;
  });
  const [correctAnswer, setCorrectAnswer] = useState<OptionKey>(editingQuestion?.correctAnswer || 'A');
  const [topicId, setTopicId] = useState<string>(initialTopicId);
  const [subtopicId, setSubtopicId] = useState<string>(initialSubtopicId);
  const [solutionHtml, setSolutionHtml] = useState(editingQuestion?.solutionText || '');
  const [solutionImage, setSolutionImage] = useState<PendingImageData | null>(() =>
    remotePending(editingQuestion?.solutionImageUrl, 'Solution image')
  );
  const [solutionInputMode, setSolutionInputMode] = useState<'text' | 'image'>(() => {
    const hasSolText = extractPlainText(editingQuestion?.solutionText || '').length > 0;
    const hasSolImage = Boolean(editingQuestion?.solutionImageUrl);
    if (!hasSolText && hasSolImage) return 'image';
    return 'text';
  });

  // Inline create topic / subtopic
  const [addingTopic, setAddingTopic] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');
  const [addingSubtopic, setAddingSubtopic] = useState(false);
  const [newSubtopicName, setNewSubtopicName] = useState('');

  // UI state
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [ignoreDuplicate, setIgnoreDuplicate] = useState(false);
  const [previousOptionsBeforeOcr, setPreviousOptionsBeforeOcr] = useState<Record<OptionKey, string> | null>(null);
  const [ocrResetSignal, setOcrResetSignal] = useState(0);
  const [ocrSidebarOpen, setOcrSidebarOpen] = useState(false);

  // Keep subtopic synced when topic changes
  const availableSubtopics = useMemo(
    () =>
      subtopics
        .filter((s) => s.topicId === topicId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [subtopics, topicId]
  );

  const handleTopicChange = (nextTopicId: string) => {
    setTopicId(nextTopicId);
    const subs = subtopics
      .filter((s) => s.topicId === nextTopicId)
      .sort((a, b) => a.name.localeCompare(b.name));
    setSubtopicId(subs[0]?.id || '');
  };

  // Duplicate detection
  const duplicateMatch = useMemo(() => {
    const plain = extractPlainText(questionHtml);
    if (plain.length < 12) return null;
    const hash = computeQuestionHash(plain, options);
    const normalized = plain.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();

    for (const q of questions) {
      if (editingQuestion && q.id === editingQuestion.id) continue;
      if (q.normalizedHash === hash) return q;
      const existingNorm = q.questionPlainText.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
      if (existingNorm.length >= 16 && existingNorm === normalized) return q;
    }
    return null;
  }, [questionHtml, options, questions, editingQuestion]);

  const handlePasteToField = async (file: File, target: 'question' | 'solution') => {
    try {
      const compressed = await compressImageFile(file);
      const filename =
        target === 'question' ? 'question-screenshot.webp' : 'solution-screenshot.webp';
      const uploadFile = await dataUrlToFile(compressed.dataUrl, filename, compressed.mimeType);
      const pending: PendingImageData = {
        dataUrl: compressed.dataUrl,
        file: uploadFile,
        mimeType: compressed.mimeType,
        sizeBytes: uploadFile.size || compressed.sizeBytes,
        name: filename,
      };
      if (target === 'question') {
        setQuestionImage(pending);
        onNotify('Screenshot attached to Question Image.', 'success');
      } else {
        setSolutionImage(pending);
        onNotify('Screenshot attached to Solution Image.', 'success');
      }
    } catch {
      onNotify('Failed to process pasted screenshot.', 'error');
    }
  };

  const resetForm = (preserveTopic = true) => {
    setQuestionHtml('');
    setQuestionImage(null);
    setOptions({ A: '', B: '', C: '', D: '' });
    setOptionImages({ A: null, B: null, C: null, D: null });
    setExpandedOptImage(null);
    setCorrectAnswer('A');
    setSolutionHtml('');
    setSolutionImage(null);
    setErrors({});
    setIgnoreDuplicate(false);
    setPreviousOptionsBeforeOcr(null);
    setOcrResetSignal((n) => n + 1);
    if (!preserveTopic) {
      setQuestionType('image');
      const firstTopic = topics[0]?.id || '';
      handleTopicChange(firstTopic);
    }
  };

  const handleCreateTopicInline = async () => {
    const trimmed = newTopicName.trim();
    if (!trimmed) return;
    const dup = topics.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (dup) {
      handleTopicChange(dup.id);
      setAddingTopic(false);
      setNewTopicName('');
      onNotify(`Selected existing topic "${dup.name}".`, 'success');
      return;
    }
    const created = await onCreateTopic(trimmed);
    setTopicId(created.id);
    setSubtopicId('');
    setAddingTopic(false);
    setNewTopicName('');
    setAddingSubtopic(true);
    onNotify(`Created topic "${created.name}".`, 'success');
  };

  const handleCreateSubtopicInline = async () => {
    const trimmed = newSubtopicName.trim();
    if (!trimmed || !topicId) return;
    const dup = availableSubtopics.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
    if (dup) {
      setSubtopicId(dup.id);
      setAddingSubtopic(false);
      setNewSubtopicName('');
      onNotify(`Selected existing subtopic "${dup.name}".`, 'success');
      return;
    }
    const created = await onCreateSubtopic(topicId, trimmed);
    setSubtopicId(created.id);
    setAddingSubtopic(false);
    setNewSubtopicName('');
    onNotify(`Created subtopic "${created.name}".`, 'success');
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    const qPlain = extractPlainText(questionHtml);

    if (qPlain.length < 3 && !questionImage) {
      if (questionType === 'image') {
        next.questionImage = 'Please upload or paste a question image, or switch to Question Text.';
      } else {
        next.question = 'Please enter the question text, or switch to Question Image.';
      }
    }
    for (const key of OPTION_KEYS) {
      if (!options[key].trim() && !optionImages[key]) {
        next[key] = `Option ${key} requires text or an image.`;
      }
    }
    if (!topicId) next.topic = 'Please select or create a topic.';
    if (!subtopicId) next.subtopic = 'Please select or create a subtopic under the selected topic.';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const uploadIfNeeded = async (
    pending: PendingImageData | null,
    folder: 'questions' | 'options' | 'solutions'
  ): Promise<string | null> => {
    if (!pending) return null;
    if (pending.remoteUrl && !pending.file) return pending.remoteUrl;
    if (!pending.file) return null;
    const uploaded = await apiUploadQuizImage(pending.file, folder);
    return uploaded.url;
  };

  const handleSave = async (keepAdding: boolean) => {
    if (!validate()) {
      onNotify('Please fix the highlighted fields before saving.', 'error');
      return;
    }
    if (duplicateMatch && !ignoreDuplicate) {
      onNotify('A duplicate question was detected. Review the warning below or click Save Again to override.', 'error');
      return;
    }

    setSaving(true);
    try {
      const prevUrls = new Set(
        [
          editingQuestion?.questionImageUrl,
          editingQuestion?.optionImageUrls?.A,
          editingQuestion?.optionImageUrls?.B,
          editingQuestion?.optionImageUrls?.C,
          editingQuestion?.optionImageUrls?.D,
          editingQuestion?.solutionImageUrl,
        ].filter((u): u is string => Boolean(u))
      );

      const [qImgUrl, optAUrl, optBUrl, optCUrl, optDUrl, solImgUrl] = await Promise.all([
        uploadIfNeeded(questionImage, 'questions'),
        uploadIfNeeded(optionImages.A, 'options'),
        uploadIfNeeded(optionImages.B, 'options'),
        uploadIfNeeded(optionImages.C, 'options'),
        uploadIfNeeded(optionImages.D, 'options'),
        uploadIfNeeded(solutionImage, 'solutions'),
      ]);

      const payload: SaveQuestionInput = {
        topicId,
        subtopicId: subtopicId || null,
        questionText: sanitizeRichHtml(questionHtml),
        questionImageUrl: qImgUrl,
        optionA: options.A.trim(),
        optionB: options.B.trim(),
        optionC: options.C.trim(),
        optionD: options.D.trim(),
        optionAImageUrl: optAUrl,
        optionBImageUrl: optBUrl,
        optionCImageUrl: optCUrl,
        optionDImageUrl: optDUrl,
        correctAnswer,
        solutionText: sanitizeRichHtml(solutionHtml) || null,
        solutionImageUrl: solImgUrl,
      };

      await onSaveQuestion(payload, editingQuestion?.id || null);

      // Clean up replaced or removed Storage images after database save succeeds
      const keptUrls = new Set(
        [qImgUrl, optAUrl, optBUrl, optCUrl, optDUrl, solImgUrl].filter(
          (u): u is string => Boolean(u)
        )
      );
      for (const oldUrl of prevUrls) {
        if (!keptUrls.has(oldUrl)) {
          void apiDeleteQuizImage(oldUrl).catch(() => {});
        }
      }

      if (editingQuestion) {
        onNotify('Question updated in Supabase.', 'success');
      } else if (keepAdding) {
        resetForm(true);
        onNotify('Question saved! Ready to add another.', 'success');
      } else {
        resetForm(true);
        onNotify('Question saved to Supabase.', 'success');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save question. Please try again.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === topicId) || null,
    [topics, topicId]
  );

  // Real-time counts derived directly from the database-backed questions array (no duplicate counting)
  const topicStats = useMemo(() => {
    const subCountMap = new Map<string, number>();
    const validSubIds = new Set(availableSubtopics.map((s) => s.id));
    let totalQuestions = 0;
    let unassignedCount = 0;
    const seenIds = new Set<string>();

    for (const q of questions) {
      if (q.topicId !== topicId) continue;
      if (seenIds.has(q.id)) continue;
      seenIds.add(q.id);
      totalQuestions += 1;

      if (q.subtopicId && validSubIds.has(q.subtopicId)) {
        subCountMap.set(q.subtopicId, (subCountMap.get(q.subtopicId) || 0) + 1);
      } else {
        unassignedCount += 1;
      }
    }

    return {
      totalQuestions,
      subCountMap,
      unassignedCount,
      selectedSubtopicCount: subtopicId ? subCountMap.get(subtopicId) || 0 : 0,
    };
  }, [questions, topicId, subtopicId, availableSubtopics]);

  const selectedTopicName = selectedTopic?.name || 'Untitled Topic';
  const selectedSubtopicName = availableSubtopics.find((s) => s.id === subtopicId)?.name || 'Untitled Subtopic';

  return (
    <div className="w-full space-y-5">
      {/* Sticky Top Action Bar */}
      <div className="sticky top-16 z-20 -mt-5 -mx-3 sm:-mx-4 lg:-mx-5 px-3 sm:px-4 lg:px-5 py-3 bg-[#F8FAFC] dark:bg-[#0B1120] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        {editingQuestion && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Questions
          </button>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOcrSidebarOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/40 px-3.5 py-2 text-sm font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-950/70 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ScanText className="h-4 w-4" />
            Import Question from Screenshot
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => resetForm(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Clear Form
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : editingQuestion ? 'Update Question' : 'Save Question'}
          </button>
        </div>
      </div>

      {/* Duplicate warning */}
      {duplicateMatch && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3.5 text-sm">
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertCircle className="h-4.5 w-4.5 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Possible duplicate question found</p>
              <p className="mt-0.5 text-xs text-amber-800/90 dark:text-amber-300/90 line-clamp-1">
                Matches: &ldquo;{duplicateMatch.questionPlainText}&rdquo;
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-200 whitespace-nowrap cursor-pointer">
            <input
              type="checkbox"
              checked={ignoreDuplicate}
              onChange={(e) => setIgnoreDuplicate(e.target.checked)}
              className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
            />
            Save anyway
          </label>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_440px] gap-5 items-start">
        {/* LEFT COLUMN — Complete Add/Edit Question Form */}
        <div className="min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">

          {/* Section: Classification */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="q-topic" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Topic *
              </label>
              <button
                type="button"
                onClick={() => setAddingTopic((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                New Topic
              </button>
            </div>
            {addingTopic ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateTopicInline();
                    }
                  }}
                  placeholder="Enter topic name..."
                  autoFocus
                  className="flex-1 rounded-lg border border-blue-400 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateTopicInline()}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setAddingTopic(false)}
                  className="rounded-lg p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Cancel new topic"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <select
                id="q-topic"
                value={topicId}
                onChange={(e) => handleTopicChange(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">Select a topic...</option>
                {topics
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            )}
            {errors.topic && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.topic}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="q-subtopic" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Subtopic *
              </label>
              <button
                type="button"
                disabled={!topicId}
                onClick={() => setAddingSubtopic((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                <Plus className="h-3.5 w-3.5" />
                New Subtopic
              </button>
            </div>
            {addingSubtopic ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newSubtopicName}
                  onChange={(e) => setNewSubtopicName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateSubtopicInline();
                    }
                  }}
                  placeholder="Enter subtopic name..."
                  autoFocus
                  className="flex-1 rounded-lg border border-blue-400 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateSubtopicInline()}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setAddingSubtopic(false)}
                  className="rounded-lg p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Cancel new subtopic"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <select
                id="q-subtopic"
                value={subtopicId}
                onChange={(e) => setSubtopicId(e.target.value)}
                disabled={!topicId}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">
                  {topicId ? (availableSubtopics.length === 0 ? 'Create a subtopic first...' : 'Select a subtopic...') : 'Choose a topic first...'}
                </option>
                {availableSubtopics.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            {errors.subtopic && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.subtopic}</p>}
          </div>
        </div>

        {/* Question Input Mode Toggle (Default: Question Image) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Question Input Mode
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1" role="tablist" aria-label="Question input mode">
              {(['image', 'text'] as QuestionType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={questionType === type}
                  onClick={() => setQuestionType(type)}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    questionType === type
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {type === 'image' ? 'Question Image' : 'Question Text'}
                </button>
              ))}
            </div>
          </div>

          {/* Preserve both states when toggling; show only the active input interface */}
          {questionType === 'image' ? (
            <div role="tabpanel" aria-label="Question Image upload">
              <ImageUploadField
                label="Question Image *"
                hint="Upload or paste a question image (max 10 MB)."
                value={questionImage}
                onChange={(val) => {
                  setQuestionImage(val);
                  if (errors.questionImage) setErrors((prev) => ({ ...prev, questionImage: '' }));
                }}
                onError={(msg) => onNotify(msg, 'error')}
              />
              {errors.questionImage && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.questionImage}</p>
              )}
              {extractPlainText(questionHtml).length > 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Your entered question text is preserved under the Question Text tab.
                </p>
              )}
            </div>
          ) : (
            <div role="tabpanel" aria-label="Question Text editor">
              <label htmlFor="q-editor" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Question Text *
              </label>
              <RichTextEditor
                id="q-editor"
                value={questionHtml}
                onChange={(val) => {
                  setQuestionHtml(val);
                  if (errors.question) setErrors((prev) => ({ ...prev, question: '' }));
                }}
                onPasteImage={(file) => void handlePasteToField(file, 'question')}
                placeholder="Enter the question clearly. You can bold key terms, add lists, or paste screenshots."
                minHeight="120px"
              />
              {errors.question && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.question}</p>}
              {questionImage && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Your attached image is preserved under the Question Image tab.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Answer Options */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Answer Options &amp; Correct Answer *
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Use the Correct Option buttons to mark the right answer
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                Correct Option
              </span>
              <div
                className="inline-flex items-center gap-1"
                role="radiogroup"
                aria-label="Correct Option"
              >
                {OPTION_KEYS.map((key) => {
                  const isSelected = correctAnswer === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setCorrectAnswer(key)}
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
          </div>

          <OptionsScreenshotOcr
            key={ocrResetSignal}
            canUndo={previousOptionsBeforeOcr !== null}
            onApplyOptions={(mapped, extracted) => {
              const hasExisting = OPTION_KEYS.some((k) => options[k].trim().length > 0);
              setPreviousOptionsBeforeOcr(hasExisting ? { ...options } : null);
              setOptions({ A: mapped.A, B: mapped.B, C: mapped.C, D: mapped.D });
              setErrors((prev) => {
                const next = { ...prev };
                for (const k of OPTION_KEYS) {
                  if (mapped[k].trim() || optionImages[k]) delete next[k];
                }
                return next;
              });
              if (extracted.detectedCount === 4) {
                onNotify('Detected 4 options and filled A–D. Select the correct answer manually.', 'success');
              } else {
                onNotify(
                  extracted.warning || `Detected ${extracted.detectedCount} options. Please review A–D.`,
                  'error'
                );
              }
            }}
            onUndoApply={() => {
              if (!previousOptionsBeforeOcr) return;
              setOptions(previousOptionsBeforeOcr);
              setPreviousOptionsBeforeOcr(null);
              onNotify('Restored previous option text.', 'success');
            }}
            onAppendToOption={(key, text) => {
              setOptions((prev) => ({
                ...prev,
                [key]: prev[key].trim() ? `${prev[key].trim()} ${text.trim()}` : text.trim(),
              }));
              setErrors((prev) => ({ ...prev, [key]: '' }));
              onNotify(`Appended extra item to Option ${key}.`, 'success');
            }}
            onError={(msg) => onNotify(msg, 'error')}
          />

          <div className="grid grid-cols-1 gap-3">
            {OPTION_KEYS.map((key) => {
              const isCorrect = correctAnswer === key;
              const optImg = optionImages[key];
              const isImgOpen = expandedOptImage === key || Boolean(optImg);
              return (
                <div key={key} className="space-y-1.5">
                  <div
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 transition-colors ${
                      isCorrect
                        ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                    }`}
                  >
                    <span
                      className={`font-mono text-sm font-semibold w-5 shrink-0 ${
                        isCorrect
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {key}.
                    </span>
                    <input
                      type="text"
                      value={options[key]}
                      onChange={(e) => {
                        setOptions((prev) => ({ ...prev, [key]: e.target.value }));
                        if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
                      }}
                      placeholder={`Enter option ${key}...`}
                      className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none py-0.5"
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedOptImage((cur) => (cur === key ? null : key))}
                      title={isImgOpen ? `Hide Option ${key} image` : `Attach image to Option ${key}`}
                      aria-label={`Attach image to Option ${key}`}
                      className={`p-1 rounded-md transition-colors shrink-0 ${
                        optImg
                          ? 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/40'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <ImagePlus className="h-4 w-4" />
                    </button>
                    {isCorrect && (
                      <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Correct
                      </span>
                    )}
                  </div>
                  {isImgOpen && (
                    <div className="pl-8 pt-1">
                      <ImageUploadField
                        label={`Option ${key} Image (optional)`}
                        hint="Upload or paste an option image (max 10 MB)."
                        value={optImg}
                        onChange={(val) =>
                          setOptionImages((prev) => ({ ...prev, [key]: val }))
                        }
                        onError={(msg) => onNotify(msg, 'error')}
                      />
                    </div>
                  )}
                  {errors[key] && <p className="text-xs text-red-600 dark:text-red-400 pl-2">{errors[key]}</p>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Detailed Solution & Explanation (Text vs. Image Toggle) */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Detailed Answer &amp; Explanation
            </span>
            <div
              className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1"
              role="tablist"
              aria-label="Detailed answer input mode"
            >
              {(['text', 'image'] as const).map((solMode) => (
                <button
                  key={solMode}
                  type="button"
                  role="tab"
                  aria-selected={solutionInputMode === solMode}
                  onClick={() => setSolutionInputMode(solMode)}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    solutionInputMode === solMode
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {solMode === 'text' ? 'Text' : 'Image'}
                </button>
              ))}
            </div>
          </div>

          {solutionInputMode === 'text' ? (
            <div role="tabpanel" aria-label="Detailed answer text editor">
              <label htmlFor="sol-editor" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Solution Explanation
              </label>
              <RichTextEditor
                id="sol-editor"
                value={solutionHtml}
                onChange={setSolutionHtml}
                onPasteImage={(file) => void handlePasteToField(file, 'solution')}
                placeholder="Explain why the correct answer is right, include formulas or key takeaways..."
                minHeight="130px"
              />
              {solutionImage && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Your attached solution image is preserved under the Image tab.
                </p>
              )}
            </div>
          ) : (
            <div role="tabpanel" aria-label="Detailed answer image upload">
              <ImageUploadField
                label="Solution Image / Screenshot (optional)"
                value={solutionImage}
                onChange={setSolutionImage}
                onError={(msg) => onNotify(msg, 'error')}
              />
              {extractPlainText(solutionHtml).length > 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Your entered solution text is preserved under the Text tab.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            {editingQuestion && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 px-4 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                Delete Question
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!editingQuestion && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Save & Add Another
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : editingQuestion ? 'Update Question' : 'Save Question'}
            </button>
          </div>
        </div>
        </div>

        {/* RIGHT COLUMN — Live Topic & Subtopic Statistics Panel */}
        <aside
          aria-label="Topic and subtopic statistics"
          className="min-w-0 lg:sticky lg:top-36 space-y-4"
        >
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Topic &amp; Subtopic Stats
              </h2>
            </div>

            {!selectedTopic ? (
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 px-4 py-8 text-center">
                <FolderOpen className="mx-auto h-6 w-6 text-slate-400 dark:text-slate-500" />
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  Select or create a topic in the form to see live question counts for it and its subtopics.
                </p>
              </div>
            ) : (
              <>
                {/* Selected Parent Topic Summary Card */}
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Selected Topic
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white break-words">
                    {selectedTopic.name}
                  </p>
                  <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-slate-200/70 dark:border-slate-700/70 pt-2.5">
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Total Questions
                    </span>
                    <span className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {topicStats.totalQuestions}
                    </span>
                  </div>
                </div>

                {/* Selected Subtopic Callout (keeps parent topic total visible above) */}
                {subtopicId && availableSubtopics.some((s) => s.id === subtopicId) && (
                  <div className="rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/35 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                        Selected Subtopic
                      </p>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {selectedSubtopicName}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-bold tabular-nums text-white">
                      {topicStats.selectedSubtopicCount}
                    </span>
                  </div>
                )}

                {/* Subtopics Card List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Subtopics
                    </span>
                    <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {availableSubtopics.length}
                    </span>
                  </div>

                  {availableSubtopics.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      No subtopics yet under this topic.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 max-h-[420px] overflow-y-auto clean-scroll pr-0.5">
                      {availableSubtopics.map((sub) => {
                        const isSelected = sub.id === subtopicId;
                        const count = topicStats.subCountMap.get(sub.id) || 0;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setSubtopicId(sub.id);
                              if (errors.subtopic) {
                                setErrors((prev) => ({ ...prev, subtopic: '' }));
                              }
                            }}
                            aria-pressed={isSelected}
                            className={`w-full flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <span className="min-w-0 flex-1 text-xs font-medium truncate">
                              {sub.name}
                            </span>
                            <span
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                isSelected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {topicStats.unassignedCount > 0 && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>Unassigned</span>
                      <span className="font-semibold tabular-nums">
                        {topicStats.unassignedCount}
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Preview Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
          onClick={() => setPreviewOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto clean-scroll rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Question Preview</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {selectedTopicName} · {selectedSubtopicName} · {questionType === 'image' ? 'Image' : 'Text'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close preview"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="space-y-4">
              {questionHtml ? (
                <SafeRichText html={questionHtml} className="text-base" />
              ) : (
                <p className="text-sm italic text-slate-400">No question text entered yet.</p>
              )}

              {questionImage && (questionImage.remoteUrl || questionImage.dataUrl) && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={questionImage.remoteUrl || questionImage.dataUrl}
                  alt="Question preview"
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-auto rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                />
              )}

              <div className="space-y-2.5 pt-2">
                {OPTION_KEYS.map((key) => {
                  const isCorrect = correctAnswer === key;
                  const optImg = optionImages[key];
                  const optSrc = optImg ? optImg.remoteUrl || optImg.dataUrl : '';
                  return (
                    <div
                      key={key}
                      className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                        isCorrect
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="font-mono font-semibold shrink-0">{key}.</span>
                        <div className="space-y-2 min-w-0 flex-1">
                          <span>{options[key] || (optSrc ? null : <em className="text-slate-400">Empty option</em>)}</span>
                          {optSrc && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={optSrc}
                              alt={`Option ${key} preview`}
                              referrerPolicy="no-referrer"
                              className="max-h-40 w-auto rounded-md border border-slate-200 dark:border-slate-700 object-contain"
                            />
                          )}
                        </div>
                      </div>
                      {isCorrect && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct Answer
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {(solutionHtml || solutionImage) && (
                <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Solution Explanation</h4>
                  {solutionHtml && <SafeRichText html={solutionHtml} className="text-sm" />}
                  {solutionImage && (solutionImage.remoteUrl || solutionImage.dataUrl) && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={solutionImage.remoteUrl || solutionImage.dataUrl}
                      alt="Solution preview"
                      referrerPolicy="no-referrer"
                      className="max-h-56 w-auto rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete this question?"
        description="This will permanently remove the question from your library. Past test attempts will keep their historical snapshot."
        confirmLabel="Delete Question"
        variant="danger"
        onConfirm={async () => {
          setConfirmDeleteOpen(false);
          if (editingQuestion) {
            await onDeleteQuestion(editingQuestion.id);
          }
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      {/* Right-Side Sliding OCR Import Sidebar */}
      <QuestionOcrSidebar
        open={ocrSidebarOpen}
        initialCorrectAnswer={correctAnswer}
        onClose={() => setOcrSidebarOpen(false)}
        onImport={(payload: ImportedQuestionPayload) => {
          const importedQuestion = payload.questionText.trim();
          if (importedQuestion) {
            setQuestionHtml(plainTextToRichHtml(importedQuestion));
            setQuestionType('text');
            setErrors((prev) => ({ ...prev, question: '', questionImage: '' }));
          }

          if (payload.options.length > 0) {
            const hasExisting = OPTION_KEYS.some((k) => options[k].trim().length > 0);
            setPreviousOptionsBeforeOcr(hasExisting ? { ...options } : null);
            const nextOptions: Record<OptionKey, string> = {
              A: payload.options[0] ?? '',
              B: payload.options[1] ?? '',
              C: payload.options[2] ?? '',
              D: payload.options[3] ?? '',
            };
            setOptions(nextOptions);
            setErrors((prev) => {
              const next = { ...prev };
              for (const k of OPTION_KEYS) {
                if (nextOptions[k].trim() || optionImages[k]) delete next[k];
              }
              return next;
            });
          }

          if (payload.correctAnswer) {
            setCorrectAnswer(payload.correctAnswer);
          }

          const extraCount = Math.max(0, payload.options.length - 4);
          if (extraCount > 0) {
            onNotify(
              `Imported question and Options A–D (Correct: ${payload.correctAnswer}). ${extraCount} extra option${extraCount === 1 ? ' was' : 's were'} not copied because the form supports 4 options.`,
              'error'
            );
          } else {
            onNotify(
              `Imported question and options into the form (Correct: Option ${payload.correctAnswer}). Review before saving.`,
              'success'
            );
          }
        }}
        onImportImages={(payload: ImportedImagesPayload) => {
          let populatedCount = 0;

          if (payload.questionImage) {
            setQuestionImage(payload.questionImage);
            setQuestionType('image');
            setErrors((prev) => ({ ...prev, question: '', questionImage: '' }));
            populatedCount += 1;
          } else if (payload.includeOcrText && payload.ocrQuestionText.trim()) {
            setQuestionHtml(plainTextToRichHtml(payload.ocrQuestionText.trim()));
            setQuestionType('text');
            setErrors((prev) => ({ ...prev, question: '', questionImage: '' }));
            populatedCount += 1;
          }

          const hasAnyOptionUpdate =
            payload.optionImages.some(Boolean) ||
            (payload.includeOcrText && payload.ocrOptions.some((o) => o.trim().length > 0));

          if (hasAnyOptionUpdate) {
            const nextOptionImages: Record<OptionKey, PendingImageData | null> = { ...optionImages };
            const nextOptions: Record<OptionKey, string> = { ...options };

            OPTION_KEYS.forEach((key, idx) => {
              const cropped = payload.optionImages[idx] ?? null;
              if (cropped) {
                nextOptionImages[key] = cropped;
                populatedCount += 1;
              } else if (payload.includeOcrText && payload.ocrOptions[idx]?.trim()) {
                nextOptions[key] = payload.ocrOptions[idx].trim();
                populatedCount += 1;
              }
            });

            setOptionImages(nextOptionImages);
            setOptions(nextOptions);
            setErrors((prev) => {
              const next = { ...prev };
              for (const k of OPTION_KEYS) {
                if (nextOptions[k].trim() || nextOptionImages[k]) delete next[k];
              }
              return next;
            });
          }

          if (payload.correctAnswer) {
            setCorrectAnswer(payload.correctAnswer);
          }

          const extraImgCount = payload.optionImages.slice(4).filter(Boolean).length;
          if (extraImgCount > 0) {
            onNotify(
              `Imported images for Options A–D (Correct: ${payload.correctAnswer}). ${extraImgCount} extra cropped option image${extraImgCount === 1 ? ' was' : 's were'} not copied because the form supports 4 options.`,
              'error'
            );
          } else if (populatedCount > 0) {
            onNotify(
              `Imported into the question form (Correct: Option ${payload.correctAnswer}). Topic and subtopic were preserved — review before saving.`,
              'success'
            );
          }
        }}
        onError={(msg) => onNotify(msg, 'error')}
      />
    </div>
  );
}
