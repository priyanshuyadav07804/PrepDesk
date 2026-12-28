'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Flag,
  Eraser,
  Send,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type {
  ActiveTestSession,
  OptionKey,
} from '@/lib/types';
import { formatDuration } from '@/lib/sanitize';
import { formatNegativeMarkLabel } from '@/lib/quiz-defaults';
import { saveActiveSession } from '@/lib/db';
import { SafeRichText } from './SafeRichText';
import { StoredImageView } from './StoredImageView';
import { ConfirmDialog } from './ConfirmDialog';

export interface QuizSubmitPayload {
  config: ActiveTestSession['config'];
  questionIds: string[];
  optionOrders: Record<string, OptionKey[]>;
  answers: Record<string, OptionKey | null>;
  markedForReview: Record<string, boolean>;
  startedAt: number;
  elapsedSeconds: number;
  timedOut: boolean;
}

interface QuizRunnerProps {
  initialSession: ActiveTestSession;
  onSubmitTest: (payload: QuizSubmitPayload) => Promise<void>;
  onExitWithoutSubmit: () => void;
}

export function QuizRunner({
  initialSession,
  onSubmitTest,
  onExitWithoutSubmit,
}: QuizRunnerProps) {
  const [session, setSession] = useState<ActiveTestSession>(initialSession);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    if (initialSession.config.timerEnabled && initialSession.endsAt) {
      return Math.max(0, Math.ceil((initialSession.endsAt - Date.now()) / 1000));
    }
    return 0;
  });
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(initialSession.elapsedSeconds || 0);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submittedRef = useRef(false);
  const sessionRef = useRef(session);
  const elapsedRef = useRef(elapsedSeconds);
  const questionScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  const finalizeAndSubmit = useCallback(
    async (timedOut: boolean) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);

      const s = sessionRef.current;
      const optionOrders: Record<string, OptionKey[]> = {};
      for (const q of s.questions) {
        optionOrders[q.questionId] = q.optionOrder.map((o) => o.originalKey);
      }

      try {
        await onSubmitTest({
          config: s.config,
          questionIds: s.questions.map((q) => q.questionId),
          optionOrders,
          answers: s.answers,
          markedForReview: s.markedForReview,
          startedAt: s.startedAt,
          elapsedSeconds: Math.max(1, elapsedRef.current),
          timedOut,
        });
      } catch {
        submittedRef.current = false;
        setSubmitting(false);
      }
    },
    [onSubmitTest]
  );

  // Auto-save active session on change
  useEffect(() => {
    if (submittedRef.current) return;
    saveActiveSession({ ...session, elapsedSeconds });
  }, [session, elapsedSeconds]);

  // Countdown timer interval
  useEffect(() => {
    const id = window.setInterval(() => {
      if (submittedRef.current) return;
      setElapsedSeconds((prev) => prev + 1);

      if (sessionRef.current.config.timerEnabled && sessionRef.current.endsAt) {
        const left = Math.max(0, Math.ceil((sessionRef.current.endsAt - Date.now()) / 1000));
        setRemainingSeconds(left);
        if (left <= 0) {
          window.clearInterval(id);
          void finalizeAndSubmit(true);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [finalizeAndSubmit]);

  // Warn before closing tab or refreshing
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const currentQuestion = session.questions[session.currentIndex];
  const currentSelected = session.answers[currentQuestion.questionId] ?? null;
  const currentMarked = Boolean(session.markedForReview[currentQuestion.questionId]);

  const stats = useMemo(() => {
    let answered = 0;
    let marked = 0;
    let answeredAndMarked = 0;
    for (const q of session.questions) {
      const hasAns = session.answers[q.questionId] != null;
      const isMark = Boolean(session.markedForReview[q.questionId]);
      if (hasAns) answered++;
      if (isMark) marked++;
      if (hasAns && isMark) answeredAndMarked++;
    }
    return {
      total: session.questions.length,
      answered,
      unanswered: session.questions.length - answered,
      marked,
      answeredAndMarked,
    };
  }, [session]);

  const goToIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(session.questions.length - 1, nextIdx));
    const targetQ = session.questions[clamped];
    setSession((prev) => ({
      ...prev,
      currentIndex: clamped,
      visited: { ...prev.visited, [targetQ.questionId]: true },
    }));
    setMobilePaletteOpen(false);
    questionScrollRef.current?.scrollTo({ top: 0 });
  };

  const selectOption = (originalKey: OptionKey) => {
    setSession((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [currentQuestion.questionId]: originalKey,
      },
      visited: { ...prev.visited, [currentQuestion.questionId]: true },
    }));
  };

  const clearResponse = () => {
    setSession((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [currentQuestion.questionId]: null,
      },
    }));
  };

  const toggleMarkForReview = () => {
    setSession((prev) => ({
      ...prev,
      markedForReview: {
        ...prev.markedForReview,
        [currentQuestion.questionId]: !prev.markedForReview[currentQuestion.questionId],
      },
    }));
  };

  const isLowTime = session.config.timerEnabled && remainingSeconds <= 60;

  const renderPaletteGridAndLegend = () => (
    <div className="space-y-5">
      <div className="grid grid-cols-5 gap-2">
        {session.questions.map((q, idx) => {
          const isCurrent = idx === session.currentIndex;
          const isAns = session.answers[q.questionId] != null;
          const isMark = Boolean(session.markedForReview[q.questionId]);

          let btnStyle =
            'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700';
          if (isAns && isMark) {
            btnStyle = 'bg-violet-600 text-white border-violet-600 hover:bg-violet-700';
          } else if (isMark) {
            btnStyle = 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600';
          } else if (isAns) {
            btnStyle = 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700';
          }

          return (
            <button
              key={q.questionId}
              type="button"
              onClick={() => goToIndex(idx)}
              aria-label={`Question ${idx + 1}${isAns ? ', answered' : ', unanswered'}${isMark ? ', marked for review' : ''}`}
              className={`relative h-10 rounded-lg border text-xs font-mono font-semibold tabular-nums transition-all ${btnStyle} ${
                isCurrent ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-slate-900' : ''
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-emerald-600 inline-block" />
            Answered
          </span>
          <span className="font-mono tabular-nums font-medium">{stats.answered}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-slate-200 dark:bg-slate-700 inline-block" />
            Unanswered
          </span>
          <span className="font-mono tabular-nums font-medium">{stats.unanswered}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-amber-500 inline-block" />
            Marked for Review
          </span>
          <span className="font-mono tabular-nums font-medium">{stats.marked}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded bg-violet-600 inline-block" />
            Answered &amp; Marked
          </span>
          <span className="font-mono tabular-nums font-medium">{stats.answeredAndMarked}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 h-dvh w-full flex flex-col overflow-hidden bg-[#F8FAFC] dark:bg-[#0B1120]">
      {/* Fixed Exam Top Bar */}
      <header className="shrink-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
            {session.config.topicName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {session.config.subtopicName || 'Full Topic Test'} · Q {session.currentIndex + 1} of{' '}
            {session.questions.length}
          </p>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-semibold tabular-nums border ${
              isLowTime
                ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
            }`}
            aria-live="polite"
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              {session.config.timerEnabled
                ? formatDuration(remainingSeconds)
                : formatDuration(elapsedSeconds)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMobilePaletteOpen(true)}
            className="lg:hidden inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200"
            aria-label="Open question palette"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setExitModalOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Exit
          </button>
        </div>
      </header>

      {/* Main Locked-Viewport Exam Layout (flush right palette, zero outer page scroll) */}
      <main className="flex-1 min-h-0 w-full flex overflow-hidden">
        {/* Left/Main Question Column (Top meta + Middle scrolling body + Pinned bottom footer) */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-slate-900">
          {/* Question header */}
          <div className="shrink-0 px-4 sm:px-8 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                Question {session.currentIndex + 1} of {session.questions.length}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {currentQuestion.subtopicName}
              </span>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              +{session.config.marksPerCorrect} /{' '}
              {formatNegativeMarkLabel(session.config.negativeMarks)}
            </span>
          </div>

          {/* Middle Question & Options Area (scrolls independently) */}
          <div
            ref={questionScrollRef}
            className="flex-1 min-h-0 overflow-y-auto clean-scroll px-4 sm:px-8 py-6"
          >
            <div className="max-w-4xl space-y-6">
              {currentQuestion.questionText && (
                <SafeRichText
                  html={currentQuestion.questionText}
                  className="text-base sm:text-[17px] leading-relaxed"
                />
              )}

              {(currentQuestion.questionImageUrl || currentQuestion.questionImageId) && (
                <StoredImageView
                  imageUrl={currentQuestion.questionImageUrl}
                  imageId={currentQuestion.questionImageId}
                  alt={`Question ${session.currentIndex + 1} diagram`}
                  maxHeightClass="max-h-96"
                />
              )}

              {/* 4 Options */}
              <div className="space-y-3 pt-2" role="radiogroup" aria-label="Answer options">
                {currentQuestion.optionOrder.map((opt) => {
                  const isSelected = currentSelected === opt.originalKey;
                  return (
                    <button
                      key={opt.displayKey}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => selectOption(opt.originalKey)}
                      className={`w-full text-left flex items-start gap-3.5 rounded-xl border px-4 py-3.5 transition-all ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/35 ring-1 ring-blue-500/30'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {opt.displayKey}
                      </span>
                      <div className="flex-1 min-w-0 space-y-2">
                        {opt.text && (
                          <span className="block text-sm sm:text-[15px] text-slate-800 dark:text-slate-100 leading-relaxed pt-0.5">
                            {opt.text}
                          </span>
                        )}
                        {opt.imageUrl && (
                          <StoredImageView
                            imageUrl={opt.imageUrl}
                            alt={`Option ${opt.displayKey} image`}
                            maxHeightClass="max-h-48"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Fixed Bottom Navigation Footer Bar */}
          <div className="shrink-0 px-4 sm:px-8 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleMarkForReview}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  currentMarked
                    ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Flag className={`h-3.5 w-3.5 ${currentMarked ? 'fill-current' : ''}`} />
                {currentMarked ? 'Marked for Review' : 'Mark for Review'}
              </button>
              <button
                type="button"
                disabled={currentSelected === null}
                onClick={clearResponse}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear Response
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={session.currentIndex === 0}
                onClick={() => goToIndex(session.currentIndex - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              {session.currentIndex < session.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goToIndex(session.currentIndex + 1)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 dark:text-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSubmitModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  Submit Test
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Desktop Sidebar Question Palette — Flush against far right edge with independent scroll */}
        <aside className="hidden lg:flex lg:flex-col w-72 xl:w-80 shrink-0 min-h-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="shrink-0 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Question Palette
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {stats.answered}/{stats.total} answered
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto clean-scroll p-5">
            {renderPaletteGridAndLegend()}
          </div>

          <div className="shrink-0 p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setSubmitModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit Test'}
            </button>
          </div>
        </aside>
      </main>

      {/* Mobile Palette Drawer */}
      {mobilePaletteOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex justify-end bg-slate-950/50"
          onClick={() => setMobilePaletteOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-80 max-w-[90vw] h-full bg-white dark:bg-slate-900 flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4">
              <div>
                <span className="block font-semibold text-sm text-slate-900 dark:text-white">
                  Test Navigator
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {stats.answered}/{stats.total} answered
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto clean-scroll p-5">
              {renderPaletteGridAndLegend()}
            </div>
            <div className="shrink-0 p-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMobilePaletteOpen(false);
                  setSubmitModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Submitting...' : 'Submit Test'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobilePaletteOpen(false);
                  setExitModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Exit Test
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Submit Dialog */}
      <ConfirmDialog
        open={submitModalOpen}
        title="Submit this test now?"
        description="Once submitted, your answers will be evaluated and permanently saved to your test history."
        details={`Answered: ${stats.answered}  ·  Unanswered: ${stats.unanswered}  ·  Marked: ${stats.marked}`}
        confirmLabel="Submit & View Results"
        onConfirm={() => {
          setSubmitModalOpen(false);
          void finalizeAndSubmit(false);
        }}
        onCancel={() => setSubmitModalOpen(false)}
      />

      {/* Confirm Leave Test Dialog */}
      <ConfirmDialog
        open={exitModalOpen}
        title="Leave active test?"
        description="Your progress is auto-saved on this device, so you can resume it later from the dashboard."
        confirmLabel="Leave for Now"
        cancelLabel="Stay in Test"
        onConfirm={() => {
          setExitModalOpen(false);
          onExitWithoutSubmit();
        }}
        onCancel={() => setExitModalOpen(false)}
      />
    </div>
  );
}
