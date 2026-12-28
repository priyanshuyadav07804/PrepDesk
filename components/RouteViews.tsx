'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Loader2, PlayCircle } from 'lucide-react';
import {
  APP_ROUTES,
  buildAddQuestionUrl,
  buildAttemptResultUrl,
  buildAttemptSolutionsUrl,
  buildTopicsUrl,
  parseSolutionFilter,
  parseSolutionIndex,
} from '@/lib/routes';
import { loadActiveSession } from '@/lib/db';
import type { ActiveTestSession } from '@/lib/types';
import { useWorkspace, type AttemptDetails } from './WorkspaceContext';
import { HomeDashboard } from './HomeDashboard';
import { AddQuestionForm } from './AddQuestionForm';
import { TopicsManager } from './TopicsManager';
import { TestHistoryView } from './TestHistoryView';
import { PerformanceAnalytics } from './PerformanceAnalytics';
import { QuizRunner } from './QuizRunner';
import { ResultDashboard } from './ResultDashboard';
import { SolutionMode } from './SolutionMode';
import { TrashView } from './TrashView';

export function HomeRouteView() {
  const router = useRouter();
  const {
    topics,
    subtopics,
    questions,
    attempts,
    savedSession,
    openTestConfig,
    resumeSavedSession,
    discardSavedSession,
    handleCreateTopic,
    handleDeleteTopic,
    notify,
  } = useWorkspace();

  return (
    <HomeDashboard
      topics={topics}
      subtopics={subtopics}
      questions={questions}
      attempts={attempts}
      savedSession={savedSession}
      onCreateTopic={handleCreateTopic}
      onStartTest={openTestConfig}
      onOpenTopicInManager={(topicId, subtopicId) =>
        router.push(buildTopicsUrl({ topicId, subtopicId: subtopicId ?? null }))
      }
      onResumeSession={resumeSavedSession}
      onDiscardSession={discardSavedSession}
      onDeleteTopic={handleDeleteTopic}
      onNotify={notify}
    />
  );
}

export function TopicsRouteView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const topicId = searchParams.get('topicId');
  const subtopicId = searchParams.get('subtopicId');

  const {
    topics,
    subtopics,
    questions,
    handleCreateTopic,
    handleRenameTopic,
    handleDeleteTopic,
    handleCreateSubtopic,
    handleRenameSubtopic,
    handleDeleteSubtopic,
    handleDeleteQuestion,
    handleMoveQuestions,
    openTestConfig,
    notify,
  } = useWorkspace();

  return (
    <TopicsManager
      key={`${topicId ?? ''}:${subtopicId ?? ''}`}
      topics={topics}
      subtopics={subtopics}
      questions={questions}
      initialTopicId={topicId}
      initialSubtopicId={subtopicId}
      onCreateTopic={handleCreateTopic}
      onRenameTopic={handleRenameTopic}
      onDeleteTopic={handleDeleteTopic}
      onCreateSubtopic={handleCreateSubtopic}
      onRenameSubtopic={handleRenameSubtopic}
      onDeleteSubtopic={handleDeleteSubtopic}
      onEditQuestion={(q) => router.push(buildAddQuestionUrl({ editId: q.id }))}
      onDeleteQuestion={handleDeleteQuestion}
      onMoveQuestions={handleMoveQuestions}
      onAddQuestionIn={(tId, sId) =>
        router.push(buildAddQuestionUrl({ topicId: tId, subtopicId: sId }))
      }
      onStartTest={openTestConfig}
      onNotify={notify}
    />
  );
}

export function AddQuestionRouteView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('edit');
  const defaultTopicId = searchParams.get('topicId') || undefined;
  const defaultSubtopicId = searchParams.get('subtopicId') || undefined;

  const {
    topics,
    subtopics,
    questions,
    handleCreateTopic,
    handleCreateSubtopic,
    handleSaveQuestion,
    handleDeleteQuestion,
    notify,
  } = useWorkspace();

  const editingQuestion = editId ? questions.find((q) => q.id === editId) || null : null;

  return (
    <AddQuestionForm
      topics={topics}
      subtopics={subtopics}
      questions={questions}
      editingQuestion={editingQuestion}
      defaultTopicId={defaultTopicId}
      defaultSubtopicId={defaultSubtopicId}
      onCreateTopic={handleCreateTopic}
      onCreateSubtopic={handleCreateSubtopic}
      onSaveQuestion={handleSaveQuestion}
      onDeleteQuestion={async (questionId) => {
        await handleDeleteQuestion(questionId);
        if (editId === questionId) {
          router.push(APP_ROUTES.topics);
        }
      }}
      onCancelEdit={() => router.push(APP_ROUTES.topics)}
      onNotify={notify}
    />
  );
}

export function HistoryRouteView() {
  const router = useRouter();
  const { attempts, topics, openTestConfig, handleDeleteAttempt } = useWorkspace();

  return (
    <TestHistoryView
      attempts={attempts}
      topics={topics}
      onViewResult={(attempt) => router.push(buildAttemptResultUrl(attempt.id))}
      onOpenSolutions={(attempt) => router.push(buildAttemptSolutionsUrl(attempt.id))}
      onRetakeTopic={openTestConfig}
      onDeleteAttempt={handleDeleteAttempt}
    />
  );
}

export function AnalyticsRouteView() {
  const { attempts, openTestConfig } = useWorkspace();

  return <PerformanceAnalytics attempts={attempts} onPracticeTopic={openTestConfig} />;
}

export function TrashRouteView() {
  const {
    trashItems,
    runTrashCleanup,
    handleRestoreTrashItem,
    handlePermanentlyDeleteTrashItem,
    notify,
  } = useWorkspace();

  return (
    <TrashView
      items={trashItems}
      onRunCleanup={runTrashCleanup}
      onRestore={handleRestoreTrashItem}
      onPermanentDelete={handlePermanentlyDeleteTrashItem}
      onNotify={notify}
    />
  );
}

const noopSubscribe = () => () => {};

export function QuizRouteView() {
  const { activeSession, handleSubmitTest, exitQuizWithoutSubmit } = useWorkspace();
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );

  const restoredSession: ActiveTestSession | null =
    isClient && !activeSession ? loadActiveSession() : null;
  const session = activeSession || restoredSession;

  if (!session && !isClient) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-500 dark:text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
        <p className="mt-3 text-sm">Restoring active test session...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] px-4 py-12 text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
            <PlayCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              No active test in progress
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Choose a topic on the home dashboard to configure and start a new quiz.
            </p>
          </div>
          <Link
            href={APP_ROUTES.home}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Go to Home
          </Link>
        </div>
      </main>
    );
  }

  return (
    <QuizRunner
      initialSession={session}
      onSubmitTest={handleSubmitTest}
      onExitWithoutSubmit={exitQuizWithoutSubmit}
    />
  );
}

function useAttemptDetailsLoader(attemptId: string) {
  const { getAttemptDetails, getCachedAttemptDetails } = useWorkspace();
  const cached = getCachedAttemptDetails(attemptId);
  const [loaded, setLoaded] = useState<{ id: string; data: AttemptDetails } | null>(
    cached ? { id: attemptId, data: cached } : null
  );
  const [error, setError] = useState<{ id: string; message: string } | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    if (getCachedAttemptDetails(attemptId)) return;

    let active = true;
    getAttemptDetails(attemptId)
      .then((data) => {
        if (active) setLoaded({ id: attemptId, data });
      })
      .catch((err) => {
        if (active) {
          setError({
            id: attemptId,
            message: err instanceof Error ? err.message : 'Could not load test attempt.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [attemptId, getAttemptDetails, getCachedAttemptDetails]);

  const data = cached || (loaded?.id === attemptId ? loaded.data : null);
  const errorMessage = error?.id === attemptId ? error.message : null;
  const isLoading = !data && !errorMessage;

  return { data, errorMessage, isLoading };
}

export function AttemptResultRouteView() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const attemptId = typeof params?.id === 'string' ? params.id : '';
  const { openTestConfig } = useWorkspace();
  const { data, errorMessage, isLoading } = useAttemptDetailsLoader(attemptId);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-500 dark:text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
        <p className="mt-3 text-sm">Loading test result...</p>
      </div>
    );
  }

  if (errorMessage || !data) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4">
        <AlertCircle className="mx-auto h-6 w-6 text-red-600 dark:text-red-400" />
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-slate-900 dark:text-white">
            Could not load test result
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {errorMessage || 'This attempt may have been deleted.'}
          </p>
        </div>
        <Link
          href={APP_ROUTES.history}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Test History
        </Link>
      </div>
    );
  }

  return (
    <ResultDashboard
      attempt={data.attempt}
      responses={data.responses}
      onReviewSolutions={(filter = 'all', idx = 0) =>
        router.push(buildAttemptSolutionsUrl(data.attempt.id, { filter, index: idx }))
      }
      onRetakeTest={() => openTestConfig(data.attempt.topicId, data.attempt.subtopicId)}
      onBackHome={() => router.push(APP_ROUTES.home)}
    />
  );
}

export function AttemptSolutionsRouteView() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const attemptId = typeof params?.id === 'string' ? params.id : '';
  const initialFilter = parseSolutionFilter(searchParams.get('filter'));
  const initialIndex = parseSolutionIndex(searchParams.get('index'));

  const { data, errorMessage, isLoading } = useAttemptDetailsLoader(attemptId);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-500 dark:text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
        <p className="mt-3 text-sm">Loading solutions...</p>
      </div>
    );
  }

  if (errorMessage || !data) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4">
        <AlertCircle className="mx-auto h-6 w-6 text-red-600 dark:text-red-400" />
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-slate-900 dark:text-white">
            Could not load solutions
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {errorMessage || 'This attempt may have been deleted.'}
          </p>
        </div>
        <Link
          href={APP_ROUTES.history}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Test History
        </Link>
      </div>
    );
  }

  return (
    <SolutionMode
      attempt={data.attempt}
      responses={data.responses}
      initialFilter={initialFilter}
      initialIndex={initialIndex}
      onBackToResult={() => router.push(buildAttemptResultUrl(data.attempt.id))}
    />
  );
}
