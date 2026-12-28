'use client';

import React, { useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { format } from 'date-fns';
import { TrendingUp, Play, AlertTriangle, CheckCircle2, BarChart3 } from 'lucide-react';
import type { TestAttempt } from '@/lib/types';
import { formatDurationReadable, formatPercent } from '@/lib/sanitize';

interface PerformanceAnalyticsProps {
  attempts: TestAttempt[];
  onPracticeTopic: (topicId: string, subtopicId: string | null) => void;
}

export function PerformanceAnalytics({
  attempts,
  onPracticeTopic,
}: PerformanceAnalyticsProps) {
  const analytics = useMemo(() => {
    const totalAttempts = attempts.length;
    let totalQuestionsAttempted = 0;
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalUnattempted = 0;
    let totalTimeSeconds = 0;

    const topicMap = new Map<
      string,
      {
        topicId: string;
        topicName: string;
        attempts: number;
        attempted: number;
        correct: number;
        wrong: number;
        unattempted: number;
      }
    >();

    const subtopicMap = new Map<
      string,
      {
        subtopicId: string;
        subtopicName: string;
        topicId: string;
        topicName: string;
        attempted: number;
        correct: number;
        wrong: number;
        unattempted: number;
      }
    >();

    const chronological = attempts.slice().sort((a, b) => a.completedAt - b.completedAt);

    for (const a of chronological) {
      totalQuestionsAttempted += a.attemptedCount;
      totalCorrect += a.correctCount;
      totalWrong += a.wrongCount;
      totalUnattempted += a.unattemptedCount;
      totalTimeSeconds += a.timeTakenSeconds;

      const t = topicMap.get(a.topicId) || {
        topicId: a.topicId,
        topicName: a.topicName,
        attempts: 0,
        attempted: 0,
        correct: 0,
        wrong: 0,
        unattempted: 0,
      };
      t.attempts += 1;
      t.attempted += a.attemptedCount;
      t.correct += a.correctCount;
      t.wrong += a.wrongCount;
      t.unattempted += a.unattemptedCount;
      topicMap.set(a.topicId, t);

      for (const sb of Object.values(a.subtopicBreakdown || {})) {
        const s = subtopicMap.get(sb.subtopicId) || {
          subtopicId: sb.subtopicId,
          subtopicName: sb.subtopicName,
          topicId: a.topicId,
          topicName: a.topicName,
          attempted: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
        };
        s.attempted += sb.attempted;
        s.correct += sb.correct;
        s.wrong += sb.wrong;
        s.unattempted += sb.unattempted;
        subtopicMap.set(sb.subtopicId, s);
      }
    }

    const overallAccuracy =
      totalQuestionsAttempted > 0 ? (totalCorrect / totalQuestionsAttempted) * 100 : 0;

    const trendData = chronological.map((a, idx) => ({
      label: `#${idx + 1} (${format(a.completedAt, 'MMM d')})`,
      topic: a.topicName,
      accuracy: Math.round(a.accuracyPercentage * 10) / 10,
      score: Math.round(a.scorePercentage * 10) / 10,
    }));

    const topicRows = Array.from(topicMap.values())
      .map((t) => ({
        ...t,
        accuracy: t.attempted > 0 ? (t.correct / t.attempted) * 100 : 0,
        shortName: t.topicName.length > 16 ? `${t.topicName.slice(0, 14)}…` : t.topicName,
      }))
      .sort((a, b) => b.accuracy - a.accuracy);

    const subtopicRows = Array.from(subtopicMap.values())
      .map((s) => ({
        ...s,
        accuracy: s.attempted > 0 ? (s.correct / s.attempted) * 100 : 0,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);

    const weakTopics = topicRows.filter((t) => t.accuracy < 70);
    const strongTopics = topicRows.filter((t) => t.accuracy >= 70);

    return {
      totalAttempts,
      totalQuestionsAttempted,
      totalCorrect,
      totalWrong,
      totalUnattempted,
      totalTimeSeconds,
      overallAccuracy,
      trendData,
      topicRows,
      subtopicRows,
      weakTopics,
      strongTopics,
    };
  }, [attempts]);

  if (attempts.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Performance Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track accuracy trends, strong subjects, and topics needing revision.
          </p>
        </div>
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-16 text-center">
          <BarChart3 className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            Complete a test to unlock analytics
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Once you submit your first timed test, accuracy trends, topic-wise breakdowns, and weak area diagnostics will appear here automatically.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Performance Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Cumulative insights across {analytics.totalAttempts} completed {analytics.totalAttempts === 1 ? 'test' : 'tests'}.
        </p>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overall Accuracy</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-violet-600 dark:text-violet-400">
            {formatPercent(analytics.overallAccuracy)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.totalCorrect} correct of {analytics.totalQuestionsAttempted}
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Tests Attempted</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {analytics.totalAttempts}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.topicRows.length} active topics
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Questions Attempted</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {analytics.totalQuestionsAttempted}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.totalCorrect} right · {analytics.totalWrong} wrong
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Practice Time</p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatDurationReadable(analytics.totalTimeSeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatDurationReadable(Math.round(analytics.totalTimeSeconds / Math.max(1, analytics.totalAttempts)))} avg / test
          </p>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Accuracy Trend Line Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Performance Improvement Over Time
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Accuracy and overall score percentage across chronological attempts
          </p>

          <div className="h-72 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.trendData} margin={{ top: 10, right: 16, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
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
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="accuracy"
                  name="Accuracy %"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#2563EB' }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="score"
                  name="Score %"
                  stroke="#7C3AED"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3, fill: '#7C3AED' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Correct vs Wrong by Topic */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Correct vs Wrong Answers
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cumulative outcome volume by topic
          </p>

          <div className="h-72 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.topicRows} margin={{ top: 10, right: 8, left: -18, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis
                  dataKey="shortName"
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
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="correct" name="Correct" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="wrong" name="Wrong" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Strong vs Weak Topics */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Weak Topics (&lt; 70% Accuracy)
            </h2>
          </div>

          {analytics.weakTopics.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Great work — all tested topics are currently at or above 70% accuracy.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.weakTopics.map((t) => (
                <li key={t.topicId} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {t.topicName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatPercent(t.accuracy)} accuracy · {t.correct}/{t.attempted} correct
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPracticeTopic(t.topicId, null)}
                    className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    Practice
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Strong Topics (≥ 70% Accuracy)
            </h2>
          </div>

          {analytics.strongTopics.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Keep practicing — topics where you reach 70%+ accuracy will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.strongTopics.map((t) => (
                <li key={t.topicId} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {t.topicName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatPercent(t.accuracy)} accuracy · {t.correct}/{t.attempted} correct
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                    {formatPercent(t.accuracy)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Topic-wise & Subtopic-wise Performance Tables */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Subtopic-Wise Performance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Sorted from lowest to highest accuracy so you can prioritize revision
          </p>
        </div>

        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-6">Subtopic</th>
                <th className="py-3 px-4">Topic</th>
                <th className="py-3 px-4 text-right">Correct / Attempted</th>
                <th className="py-3 px-4 w-44">Accuracy</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
              {analytics.subtopicRows.map((s) => (
                <tr key={s.subtopicId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                  <td className="py-3.5 px-6 font-medium text-slate-900 dark:text-white">
                    {s.subtopicName}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                    {s.topicName}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 dark:text-slate-300">
                    {s.correct} / {s.attempted}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            s.accuracy >= 70
                              ? 'bg-emerald-500'
                              : s.accuracy >= 45
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, s.accuracy))}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-semibold w-11 text-right text-slate-700 dark:text-slate-300">
                        {formatPercent(s.accuracy)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <button
                      type="button"
                      onClick={() => onPracticeTopic(s.topicId, s.subtopicId)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Test
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
