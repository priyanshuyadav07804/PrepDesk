'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  MinusCircle,
} from 'lucide-react';
import { OPTION_KEYS, type AttemptResponse, type ResponseStatus, type TestAttempt } from '@/lib/types';
import { SafeRichText } from './SafeRichText';
import { StoredImageView } from './StoredImageView';

interface SolutionModeProps {
  attempt: TestAttempt;
  responses: AttemptResponse[];
  initialFilter?: 'all' | ResponseStatus;
  initialIndex?: number;
  onBackToResult: () => void;
}

export function SolutionMode({
  attempt,
  responses,
  initialFilter = 'all',
  initialIndex = 0,
  onBackToResult,
}: SolutionModeProps) {
  const [filter, setFilter] = useState<'all' | ResponseStatus>(initialFilter);
  const [currentIdx, setCurrentIdx] = useState(initialIndex);

  const filteredResponses = useMemo(() => {
    if (filter === 'all') return responses;
    return responses.filter((r) => r.status === filter);
  }, [responses, filter]);

  const safeIdx = Math.min(currentIdx, Math.max(0, filteredResponses.length - 1));
  const current = filteredResponses[safeIdx] || null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && safeIdx < filteredResponses.length - 1) {
        setCurrentIdx(safeIdx + 1);
      } else if (e.key === 'ArrowLeft' && safeIdx > 0) {
        setCurrentIdx(safeIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safeIdx, filteredResponses.length]);

  const handleFilterChange = (next: 'all' | ResponseStatus) => {
    setFilter(next);
    setCurrentIdx(0);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToResult}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Result Summary
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Solution Mode
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {attempt.topicName}
            {attempt.subtopicName ? ` · ${attempt.subtopicName}` : ''}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 overflow-x-auto">
          {(
            [
              { key: 'all', label: `All (${responses.length})` },
              { key: 'correct', label: `Correct (${attempt.correctCount})` },
              { key: 'wrong', label: `Wrong (${attempt.wrongCount})` },
              { key: 'unattempted', label: `Unattempted (${attempt.unattemptedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleFilterChange(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                filter === tab.key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Number Navigator */}
      {filteredResponses.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto clean-scroll pb-1">
          {filteredResponses.map((r, idx) => {
            const active = idx === safeIdx;
            let cls =
              'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
            if (r.status === 'correct') {
              cls = 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
            } else if (r.status === 'wrong') {
              cls = 'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800';
            }

            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`h-9 min-w-[2.25rem] px-2 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-all shrink-0 ${cls} ${
                  active ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-[#0B1120]' : ''
                }`}
              >
                {r.questionOrder + 1}
              </button>
            );
          })}
        </div>
      )}

      {!current ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No questions found for this filter.
        </div>
      ) : (
        <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Status bar */}
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                Question {current.questionOrder + 1}
              </span>
              <span className="mx-2 text-slate-300 dark:text-slate-600">·</span>
              <span>{current.subtopicName}</span>
            </div>

            <div>
              {current.status === 'correct' && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Correct Answer
                </span>
              )}
              {current.status === 'wrong' && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400">
                  <XCircle className="h-4 w-4" />
                  Incorrect Answer
                </span>
              )}
              {current.status === 'unattempted' && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400">
                  <MinusCircle className="h-4 w-4" />
                  Unattempted
                </span>
              )}
            </div>
          </div>

          {/* Question & Options */}
          <div className="p-6 space-y-6">
            {current.questionText && (
              <SafeRichText html={current.questionText} className="text-base sm:text-[17px]" />
            )}

            {(current.questionImageUrl || current.questionImageId) && (
              <StoredImageView
                imageUrl={current.questionImageUrl}
                imageId={current.questionImageId}
                alt={`Question ${current.questionOrder + 1} image`}
                maxHeightClass="max-h-96"
              />
            )}

            <div className="space-y-2.5 pt-1">
              {(current.optionOrder.length === 4 ? current.optionOrder : OPTION_KEYS).map(
                (origKey, displayIdx) => {
                  const displayLabel = OPTION_KEYS[displayIdx] || origKey;
                  const isCorrectOpt = origKey === current.correctAnswer;
                  const isUserPick = origKey === current.selectedAnswer;

                  let style =
                    'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200';
                  if (isCorrectOpt) {
                    style =
                      'border-emerald-500 bg-emerald-50/70 dark:border-emerald-600 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100';
                  } else if (isUserPick && !isCorrectOpt) {
                    style =
                      'border-red-400 bg-red-50/70 dark:border-red-700 dark:bg-red-950/35 text-red-950 dark:text-red-100';
                  }

                  return (
                    <div
                      key={origKey}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border px-4 py-3.5 text-sm ${style}`}
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <span className="font-mono font-semibold shrink-0">{displayLabel}.</span>
                        <div className="space-y-2 min-w-0 flex-1">
                          {current.options[origKey] && (
                            <span className="block">{current.options[origKey]}</span>
                          )}
                          {current.optionImageUrls?.[origKey] && (
                            <StoredImageView
                              imageUrl={current.optionImageUrls[origKey]}
                              alt={`Option ${displayLabel} image`}
                              maxHeightClass="max-h-48"
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-semibold shrink-0 pl-6 sm:pl-0">
                        {isCorrectOpt && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Correct Answer
                          </span>
                        )}
                        {isUserPick && !isCorrectOpt && (
                          <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                            <XCircle className="h-3.5 w-3.5" />
                            Your Answer
                          </span>
                        )}
                        {isUserPick && isCorrectOpt && (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            (Your Pick)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            {/* Detailed Solution */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-6 space-y-3">
              <h2 className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                Detailed Solution & Explanation
              </h2>
              {current.solutionText ? (
                <SafeRichText html={current.solutionText} className="text-sm sm:text-[15px]" />
              ) : !current.solutionImageUrl && !current.solutionImageId ? (
                <p className="text-sm italic text-slate-500 dark:text-slate-400">
                  No written explanation was provided for this question.
                </p>
              ) : null}

              {(current.solutionImageUrl || current.solutionImageId) && (
                <div className="pt-2">
                  <StoredImageView
                    imageUrl={current.solutionImageUrl}
                    imageId={current.solutionImageId}
                    alt={`Solution diagram for question ${current.questionOrder + 1}`}
                    maxHeightClass="max-h-96"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Prev / Next */}
          <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setCurrentIdx(safeIdx - 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous Question
            </button>

            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums hidden sm:inline">
              {safeIdx + 1} / {filteredResponses.length}
            </span>

            <button
              type="button"
              disabled={safeIdx >= filteredResponses.length - 1}
              onClick={() => setCurrentIdx(safeIdx + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 dark:text-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 transition-colors"
            >
              Next Question
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </article>
      )}
    </div>
  );
}
