'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  BookOpen,
  RotateCcw,
  ArrowLeft,
  Clock,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { format } from 'date-fns';
import type { AttemptResponse, ResponseStatus, TestAttempt } from '@/lib/types';
import { formatDurationReadable, formatPercent } from '@/lib/sanitize';
import { extractPlainText } from '@/lib/sanitize';

interface ResultDashboardProps {
  attempt: TestAttempt;
  responses: AttemptResponse[];
  onReviewSolutions: (filter?: 'all' | ResponseStatus, startIndex?: number) => void;
  onRetakeTest: () => void;
  onBackHome: () => void;
}

export function ResultDashboard({
  attempt,
  responses,
  onReviewSolutions,
  onRetakeTest,
  onBackHome,
}: ResultDashboardProps) {
  const [sectionTab, setSectionTab] = useState<'correct' | 'wrong' | 'unattempted'>(
    attempt.wrongCount > 0 ? 'wrong' : attempt.correctCount > 0 ? 'correct' : 'unattempted'
  );

  const pieData = useMemo(
    () =>
      [
        { name: 'Correct', value: attempt.correctCount, color: '#059669' },
        { name: 'Wrong', value: attempt.wrongCount, color: '#DC2626' },
        { name: 'Unattempted', value: attempt.unattemptedCount, color: '#94A3B8' },
      ].filter((d) => d.value > 0),
    [attempt]
  );

  const subtopicData = useMemo(() => {
    return Object.values(attempt.subtopicBreakdown)
      .map((s) => ({
        name: s.subtopicName.length > 18 ? `${s.subtopicName.slice(0, 16)}…` : s.subtopicName,
        fullName: s.subtopicName,
        accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0,
        correct: s.correct,
        wrong: s.wrong,
        unattempted: s.unattempted,
      }))
      .sort((a, b) => b.accuracy - a.accuracy);
  }, [attempt]);

  const filteredByTab = useMemo(() => {
    return responses
      .map((r, originalIdx) => ({ response: r, originalIdx }))
      .filter((item) => item.response.status === sectionTab);
  }, [responses, sectionTab]);

  return (
    <div className="space-y-7 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Test Result Analysis
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {attempt.topicName}
            {attempt.subtopicName ? ` · ${attempt.subtopicName}` : ' · Complete Topic'}
            {' · '}
            {format(attempt.completedAt, 'MMM d, yyyy · h:mm a')}
            {attempt.timedOut ? ' · Auto-submitted (time expired)' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRetakeTest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            Retake Test
          </button>
          <button
            type="button"
            onClick={() => onReviewSolutions('all', 0)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4" />
            Review Test with Solutions
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-2 md:grid-cols-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y md:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Accuracy</p>
          <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-violet-600 dark:text-violet-400">
            {formatPercent(attempt.accuracyPercentage)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {attempt.correctCount} / {attempt.attemptedCount} attempted
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Marks Obtained</p>
          <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {attempt.marksObtained}
            <span className="text-lg font-normal text-slate-400">/{attempt.maxMarks}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatPercent(attempt.scorePercentage)} overall score
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Breakdown</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {attempt.correctCount}
            </span>
            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
              <XCircle className="h-3.5 w-3.5" />
              {attempt.wrongCount}
            </span>
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <MinusCircle className="h-3.5 w-3.5" />
              {attempt.unattemptedCount}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {attempt.totalQuestions} total questions
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Time Taken</p>
          <p className="mt-1.5 inline-flex items-center gap-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            <Clock className="h-5 w-5 text-slate-400 hidden sm:inline" />
            {formatDurationReadable(attempt.timeTakenSeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {attempt.durationAllocatedSeconds
              ? `of ${formatDurationReadable(attempt.durationAllocatedSeconds)} allotted`
              : 'Untimed session'}
          </p>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Donut Chart */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Answer Distribution
          </h2>
          <div className="h-56 w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={2}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid rgba(148,163,184,0.35)',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center border-t border-slate-100 dark:border-slate-800 pt-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Correct</p>
              <p className="mt-0.5 text-sm font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {attempt.correctCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Wrong</p>
              <p className="mt-0.5 text-sm font-mono font-semibold text-red-600 dark:text-red-400 tabular-nums">
                {attempt.wrongCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Unattempted</p>
              <p className="mt-0.5 text-sm font-mono font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                {attempt.unattemptedCount}
              </p>
            </div>
          </div>
        </div>

        {/* Subtopic Bar Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Subtopic Breakdown
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Correct, incorrect, and unattempted counts across subtopics in this test
          </p>
          <div className="h-64 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subtopicData} margin={{ top: 8, right: 8, left: -18, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid rgba(148,163,184,0.35)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="correct" name="Correct" stackId="a" fill="#059669" radius={[0, 0, 0, 0]} />
                <Bar dataKey="wrong" name="Wrong" stackId="a" fill="#DC2626" />
                <Bar dataKey="unattempted" name="Unattempted" stackId="a" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Formula & Progress summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-slate-800 dark:text-slate-200">
            Correct Answer Percentage
          </span>
          <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
            {formatPercent(attempt.scorePercentage)} ({attempt.correctCount} of {attempt.totalQuestions})
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, attempt.scorePercentage))}%` }}
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Accuracy is calculated as (Correct Answers / Attempted Questions) × 100.
        </p>
      </section>

      {/* Separate sections for Correct / Incorrect / Unattempted Questions */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            {(
              [
                { key: 'correct', label: `Correct (${attempt.correctCount})` },
                { key: 'wrong', label: `Incorrect (${attempt.wrongCount})` },
                { key: 'unattempted', label: `Unattempted (${attempt.unattemptedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSectionTab(tab.key)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  sectionTab === tab.key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onReviewSolutions(sectionTab, 0)}
            disabled={filteredByTab.length === 0}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-40 whitespace-nowrap"
          >
            Open filtered in Solution Mode →
          </button>
        </div>

        {filteredByTab.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No {sectionTab === 'wrong' ? 'incorrect' : sectionTab} questions in this attempt.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredByTab.map(({ response, originalIdx }) => (
              <li
                key={response.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Q{originalIdx + 1} · {response.subtopicName} ·{' '}
                    {response.status === 'correct' && (
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">Correct</span>
                    )}
                    {response.status === 'wrong' && (
                      <span className="font-medium text-red-600 dark:text-red-400">
                        Your Answer: {response.selectedAnswer} · Correct: {response.correctAnswer}
                      </span>
                    )}
                    {response.status === 'unattempted' && (
                      <span className="font-medium text-slate-600 dark:text-slate-400">
                        Unattempted · Correct: {response.correctAnswer}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 line-clamp-2">
                    {extractPlainText(response.questionText) || 'Image-based question'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onReviewSolutions('all', originalIdx)}
                  className="self-start sm:self-center shrink-0 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  View Solution
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
