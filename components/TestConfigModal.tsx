'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Play, X, Clock, Shuffle, ListChecks } from 'lucide-react';
import type { Question, Subtopic, TestConfig, Topic } from '@/lib/types';
import {
  calculateTestDurationSeconds,
  DEFAULT_NEGATIVE_MARKS,
  DEFAULT_SHUFFLE_OPTIONS,
  DEFAULT_SHUFFLE_QUESTIONS,
  formatCalculatedDuration,
  normalizeNegativeMarks,
} from '@/lib/quiz-defaults';

interface TestConfigModalProps {
  open: boolean;
  topic: Topic | null;
  subtopics: Subtopic[];
  questions: Question[];
  initialSubtopicId: string | null;
  onStart: (config: TestConfig) => void;
  onClose: () => void;
}

const ONE_THIRD = String(1 / 3);

export function TestConfigModal(props: TestConfigModalProps) {
  if (!props.open || !props.topic) return null;
  const resetKey = `${props.topic.id}_${props.initialSubtopicId || 'ALL'}`;
  return (
    <TestConfigModalInner
      key={resetKey}
      topic={props.topic}
      subtopics={props.subtopics}
      questions={props.questions}
      initialSubtopicId={props.initialSubtopicId}
      onStart={props.onStart}
      onClose={props.onClose}
    />
  );
}

interface InnerProps {
  topic: Topic;
  subtopics: Subtopic[];
  questions: Question[];
  initialSubtopicId: string | null;
  onStart: (config: TestConfig) => void;
  onClose: () => void;
}

function TestConfigModalInner({
  topic,
  subtopics,
  questions,
  initialSubtopicId,
  onStart,
  onClose,
}: InnerProps) {
  const initSub = initialSubtopicId || 'ALL';
  const initPoolSize = questions.filter(
    (q) => q.topicId === topic.id && (initSub === 'ALL' || q.subtopicId === initSub)
  ).length;

  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string>(initSub);
  const [useAllQuestions, setUseAllQuestions] = useState(true);
  const [customCount, setCustomCount] = useState(Math.min(10, Math.max(1, initPoolSize)));
  const [shuffleQuestions, setShuffleQuestions] = useState(DEFAULT_SHUFFLE_QUESTIONS);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [negativeMarksValue, setNegativeMarksValue] = useState<string>(ONE_THIRD);

  const topicSubtopics = useMemo(
    () =>
      subtopics
        .filter((s) => s.topicId === topic.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [topic.id, subtopics]
  );

  const availablePool = useMemo(() => {
    return questions.filter((q) => {
      if (q.topicId !== topic.id) return false;
      if (selectedSubtopicId !== 'ALL' && q.subtopicId !== selectedSubtopicId) return false;
      return true;
    });
  }, [topic.id, questions, selectedSubtopicId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const maxAvailable = availablePool.length;
  const effectiveCount = useAllQuestions
    ? maxAvailable
    : Math.max(1, Math.min(customCount, maxAvailable));

  // Automatically calculated: Number of Questions × 1 minute 15 seconds (75s)
  const calculatedDurationSeconds = calculateTestDurationSeconds(effectiveCount);
  const formattedDuration = formatCalculatedDuration(calculatedDurationSeconds);

  const handleLaunch = () => {
    if (maxAvailable === 0) return;
    const chosenSub =
      selectedSubtopicId === 'ALL'
        ? null
        : topicSubtopics.find((s) => s.id === selectedSubtopicId) || null;

    const parsedNeg = Number(negativeMarksValue);
    const effectiveNegative = Number.isFinite(parsedNeg)
      ? normalizeNegativeMarks(parsedNeg)
      : DEFAULT_NEGATIVE_MARKS;

    onStart({
      topicId: topic.id,
      topicName: topic.name,
      subtopicId: chosenSub ? chosenSub.id : null,
      subtopicName: chosenSub ? chosenSub.name : null,
      questionCount: effectiveCount,
      shuffleQuestions,
      shuffleOptions: DEFAULT_SHUFFLE_OPTIONS,
      timerEnabled,
      durationMinutes: calculatedDurationSeconds / 60,
      durationSeconds: calculatedDurationSeconds,
      marksPerCorrect: 1,
      negativeMarks: effectiveNegative,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="test-config-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto clean-scroll rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
          <div>
            <h2
              id="test-config-title"
              className="text-xl font-bold text-slate-900 dark:text-white"
            >
              Configure Test
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {topic.name} ·{' '}
              <span className="tabular-nums">
                {maxAvailable} available {maxAvailable === 1 ? 'question' : 'questions'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Close test configuration"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Scope: Complete topic vs subtopic */}
          <div>
            <label htmlFor="cfg-subtopic" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Test Scope
            </label>
            <select
              id="cfg-subtopic"
              value={selectedSubtopicId}
              onChange={(e) => {
                setSelectedSubtopicId(e.target.value);
                setUseAllQuestions(true);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">
                Complete Topic ({questions.filter((q) => q.topicId === topic.id).length} questions)
              </option>
              {topicSubtopics.map((sub) => {
                const subCount = questions.filter((q) => q.subtopicId === sub.id).length;
                return (
                  <option key={sub.id} value={sub.id} disabled={subCount === 0}>
                    {sub.name} ({subCount} {subCount === 1 ? 'question' : 'questions'})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Question count */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                <ListChecks className="h-4 w-4 text-slate-400" />
                Number of Questions
              </span>
              <span className="text-sm font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                {effectiveCount} / {maxAvailable}
              </span>
            </div>

            <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setUseAllQuestions(true)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  useAllQuestions
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All Questions ({maxAvailable})
              </button>
              <button
                type="button"
                disabled={maxAvailable <= 1}
                onClick={() => {
                  setUseAllQuestions(false);
                  setCustomCount(Math.min(maxAvailable, Math.max(1, customCount)));
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors disabled:opacity-50 ${
                  !useAllQuestions
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Custom Count
              </button>
            </div>

            {!useAllQuestions && maxAvailable > 1 && (
              <div className="flex items-center gap-4 pt-1">
                <input
                  type="range"
                  min={1}
                  max={maxAvailable}
                  value={Math.min(customCount, maxAvailable)}
                  onChange={(e) => setCustomCount(Number(e.target.value))}
                  className="flex-1 accent-blue-600"
                />
                <input
                  type="number"
                  min={1}
                  max={maxAvailable}
                  value={Math.min(customCount, maxAvailable)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) setCustomCount(Math.max(1, Math.min(maxAvailable, n)));
                  }}
                  className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-sm font-mono tabular-nums text-center"
                />
              </div>
            )}
          </div>

          {/* Automatic Test Duration Summary */}
          <div className="rounded-lg border border-blue-100 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/25 px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <div>
                <span className="block text-sm font-medium text-slate-900 dark:text-white">
                  Automatic Test Duration
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {effectiveCount} {effectiveCount === 1 ? 'question' : 'questions'} × 1 minute 15 seconds
                </span>
              </div>
            </div>
            <span className="text-sm font-mono font-semibold text-blue-700 dark:text-blue-300 text-right tabular-nums">
              {timerEnabled ? formattedDuration : 'Timer off'}
            </span>
          </div>

          {/* Shuffle & Timer toggles */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3.5">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Shuffle className="h-4 w-4 text-slate-400" />
                <div>
                  <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                    Shuffle Questions
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Enabled by default; options remain in original A–D order
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-4.5 w-4.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-slate-400" />
                <div>
                  <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                    Enable Countdown Timer
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Uses automatic duration and submits when time expires
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={timerEnabled}
                onChange={(e) => setTimerEnabled(e.target.checked)}
                className="h-4.5 w-4.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </div>

          {/* Marking Scheme */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Marking Scheme: <span className="font-mono text-slate-900 dark:text-white">+1</span> correct ·{' '}
              <span className="font-mono text-slate-900 dark:text-white">0</span> unanswered
            </span>
            <select
              value={negativeMarksValue}
              onChange={(e) => setNegativeMarksValue(e.target.value)}
              aria-label="Negative marking per wrong answer"
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300"
            >
              <option value={ONE_THIRD}>−1/3 per wrong answer (Default)</option>
              <option value="0">No negative marking (0)</option>
              <option value="0.25">−0.25 per wrong answer</option>
              <option value="0.5">−0.50 per wrong answer</option>
              <option value="1">−1.00 per wrong answer</option>
            </select>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 px-6 py-4 bg-slate-50/50 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={maxAvailable === 0}
            onClick={handleLaunch}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition-colors whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            Start Test ({effectiveCount} Q{timerEnabled ? ` · ${formattedDuration}` : ''})
          </button>
        </div>
      </div>
    </div>
  );
}
