'use client';

import React, { useMemo, useState } from 'react';
import {
  Eye,
  BookOpen,
  Trash2,
  RotateCcw,
  GitCompare,
  X,
  History,
} from 'lucide-react';
import { format } from 'date-fns';
import type { TestAttempt, Topic } from '@/lib/types';
import { formatDurationReadable, formatPercent } from '@/lib/sanitize';
import { ConfirmDialog } from './ConfirmDialog';

interface TestHistoryViewProps {
  attempts: TestAttempt[];
  topics: Topic[];
  onViewResult: (attempt: TestAttempt) => void;
  onOpenSolutions: (attempt: TestAttempt) => void;
  onRetakeTopic: (topicId: string, subtopicId: string | null) => void;
  onDeleteAttempt: (attemptId: string) => Promise<void>;
}

export function TestHistoryView({
  attempts,
  topics,
  onViewResult,
  onOpenSolutions,
  onRetakeTopic,
  onDeleteAttempt,
}: TestHistoryViewProps) {
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'oldest' | 'accuracy-high' | 'accuracy-low'>('recent');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TestAttempt | null>(null);

  const filtered = useMemo(() => {
    const list = attempts.filter((a) => topicFilter === 'ALL' || a.topicId === topicFilter);
    list.sort((a, b) => {
      switch (sortBy) {
        case 'recent':
          return b.completedAt - a.completedAt;
        case 'oldest':
          return a.completedAt - b.completedAt;
        case 'accuracy-high':
          return b.accuracyPercentage - a.accuracyPercentage;
        case 'accuracy-low':
          return a.accuracyPercentage - b.accuracyPercentage;
        default:
          return 0;
      }
    });
    return list;
  }, [attempts, topicFilter, sortBy]);

  const compareAttempts = useMemo(
    () =>
      compareIds
        .map((id) => attempts.find((a) => a.id === id))
        .filter((a): a is TestAttempt => Boolean(a))
        .sort((a, b) => a.completedAt - b.completedAt),
    [compareIds, attempts]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Test History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Every completed attempt is permanently saved separately so you can review solutions and track progress over time.
          </p>
        </div>

        {compareIds.length >= 2 && (
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-700 px-4 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <GitCompare className="h-4 w-4" />
            Compare ({compareIds.length})
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            aria-label="Filter history by topic"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Topics ({attempts.length})</option>
            {topics
              .slice()
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort test history"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
          >
            <option value="recent">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="accuracy-high">Highest Accuracy</option>
            <option value="accuracy-low">Lowest Accuracy</option>
          </select>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Select 2–4 checkboxes to compare attempts side by side
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-14 text-center">
          <History className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No test attempts recorded
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Start a test from the Home dashboard or Topics Manager to begin tracking attempts.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 pl-4 pr-2 w-10">
                    <span className="sr-only">Compare</span>
                  </th>
                  <th className="py-3 px-3">Topic &amp; Scope</th>
                  <th className="py-3 px-3 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Questions</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">C / W / U</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Marks</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Accuracy</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Time</th>
                  <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((a) => {
                  const selected = compareIds.includes(a.id);
                  return (
                    <tr
                      key={a.id}
                      className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors ${
                        selected ? 'bg-violet-50/40 dark:bg-violet-950/20' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleCompare(a.id)}
                          aria-label={`Select ${a.topicName} attempt for comparison`}
                          className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                        />
                      </td>
                      <td className="py-3.5 px-3 min-w-[180px]">
                        <button
                          type="button"
                          onClick={() => onViewResult(a)}
                          className="text-left font-medium text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                        >
                          {a.topicName}
                        </button>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {a.subtopicName || 'Complete Topic'}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {format(a.completedAt, 'MMM d, yyyy')}
                        <span className="block text-slate-400 dark:text-slate-500">
                          {format(a.completedAt, 'h:mm a')}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {a.totalQuestions}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{a.correctCount}</span>
                        {' / '}
                        <span className="text-red-600 dark:text-red-400 font-semibold">{a.wrongCount}</span>
                        {' / '}
                        <span className="text-slate-500">{a.unattemptedCount}</span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {a.marksObtained}/{a.maxMarks}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        <span
                          className={
                            a.accuracyPercentage >= 75
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : a.accuracyPercentage >= 50
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                          }
                        >
                          {formatPercent(a.accuracyPercentage)}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDurationReadable(a.timeTakenSeconds)}
                      </td>
                      <td className="py-3.5 pl-3 pr-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onViewResult(a)}
                            title="View result analysis"
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenSolutions(a)}
                            title="Open solution mode"
                            className="p-1.5 rounded-md text-slate-500 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/40 transition-colors"
                          >
                            <BookOpen className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRetakeTopic(a.topicId, a.subtopicId)}
                            title="Retake test"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(a)}
                            title="Delete attempt"
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Side-by-Side Attempt Comparison Modal */}
      {compareOpen && compareAttempts.length >= 2 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
          onClick={() => setCompareOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto clean-scroll rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Compare Attempts
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Ordered chronologically from earliest to latest
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Metric</th>
                    {compareAttempts.map((a, idx) => (
                      <th key={a.id} className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                        Attempt {idx + 1}: {a.topicName}
                        <span className="block font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          {format(a.completedAt, 'MMM d, h:mm a')}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Scope</td>
                    {compareAttempts.map((a) => (
                      <td key={a.id} className="py-2.5 px-3">{a.subtopicName || 'Full Topic'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Accuracy</td>
                    {compareAttempts.map((a) => (
                      <td key={a.id} className="py-2.5 px-3 font-mono font-semibold text-violet-600 dark:text-violet-400">
                        {formatPercent(a.accuracyPercentage)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Marks Obtained</td>
                    {compareAttempts.map((a) => (
                      <td key={a.id} className="py-2.5 px-3 font-mono">
                        {a.marksObtained} / {a.maxMarks}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Correct</td>
                    {compareAttempts.map((a) => (
                      <td key={a.id} className="py-2.5 px-3 font-mono text-emerald-700 dark:text-emerald-400">
                        {a.correctCount}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Wrong</td>
                    {compareAttempts.map((a) => (
                      <td key={a.id} className="py-2.5 px-3 font-mono text-red-600 dark:text-red-400">
                        {a.wrongCount}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Unattempted</td>
                    {compareAttempts.map((a) => (
                      <td key={a.id} className="py-2.5 px-3 font-mono text-slate-500">
                        {a.unattemptedCount}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-slate-500">Time Taken</td>
                    {compareAttempts.map((a) => (
                      <td key={a.id} className="py-2.5 px-3 font-mono">
                        {formatDurationReadable(a.timeTakenSeconds)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Delete Attempt Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete test attempt?"
        description={
          deleteTarget
            ? `Remove the ${deleteTarget.topicName} attempt from ${format(deleteTarget.completedAt, 'MMM d, yyyy')}? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Attempt"
        variant="danger"
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          setCompareIds((prev) => prev.filter((x) => x !== id));
          await onDeleteAttempt(id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
