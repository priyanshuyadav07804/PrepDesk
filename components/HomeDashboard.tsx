'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  X,
  Play,
  FolderOpen,
  FolderTree,
  FileText,
  Trash2,
  Check,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import type {
  ActiveTestSession,
  Question,
  Subtopic,
  TestAttempt,
  Topic,
} from '@/lib/types';
import { ConfirmDialog } from './ConfirmDialog';

interface HomeDashboardProps {
  topics: Topic[];
  subtopics: Subtopic[];
  questions: Question[];
  attempts: TestAttempt[];
  savedSession: ActiveTestSession | null;
  onCreateTopic: (name: string) => Promise<Topic>;
  onStartTest: (topicId: string, subtopicId: string | null) => void;
  onOpenTopicInManager: (topicId: string, subtopicId?: string | null) => void;
  onDeleteTopic: (topicId: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onResumeSession: () => void;
  onDiscardSession: () => void;
}

export function HomeDashboard({
  topics,
  subtopics,
  questions,
  attempts,
  onCreateTopic,
  onStartTest,
  onOpenTopicInManager,
  onDeleteTopic,
  onNotify,
}: HomeDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const searchContainerRef = useRef<HTMLElement>(null);
  const [pendingDeleteTopic, setPendingDeleteTopic] = useState<{
    topic: Topic;
    questionCount: number;
    subtopicCount: number;
    attemptCount: number;
  } | null>(null);
  const [deletingTopicId, setDeletingTopicId] = useState<string | null>(null);

  // Inline "Add Topic" card state
  const [draftTopicActive, setDraftTopicActive] = useState(false);
  const [draftTopicName, setDraftTopicName] = useState('');
  const [draftTopicError, setDraftTopicError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [creatingTopic, setCreatingTopic] = useState(false);
  const draftCardRef = useRef<HTMLElement>(null);
  const draftInputRef = useRef<HTMLInputElement>(null);
  const addTopicBtnRef = useRef<HTMLButtonElement>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const triggerEmptyValidation = useCallback((message = 'Please enter a topic name first.') => {
    setDraftTopicError(message);
    setIsShaking(false);
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      setIsShaking(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setIsShaking(false);
      }, 380);
    });
    window.requestAnimationFrame(() => {
      draftInputRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  // Auto-focus input when inline topic card opens
  useEffect(() => {
    if (!draftTopicActive) return;
    const raf = window.requestAnimationFrame(() => {
      draftInputRef.current?.focus();
      draftCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [draftTopicActive]);

  // Keep card open and trigger red border + shake if user clicks outside while input is empty
  useEffect(() => {
    if (!draftTopicActive) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (draftCardRef.current?.contains(target)) return;

      if (!draftTopicName.trim()) {
        e.preventDefault();
        triggerEmptyValidation('Please enter a topic name first.');
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [draftTopicActive, draftTopicName, triggerEmptyValidation]);

  const handleOpenDraftTopic = () => {
    if (draftTopicActive) {
      if (!draftTopicName.trim()) {
        triggerEmptyValidation('Please enter a topic name first.');
      } else {
        draftInputRef.current?.focus();
      }
      return;
    }
    setDraftTopicName('');
    setDraftTopicError(null);
    setDraftTopicActive(true);
  };

  const handleCancelDraftTopic = () => {
    if (creatingTopic) return;
    setDraftTopicActive(false);
    setDraftTopicName('');
    setDraftTopicError(null);
    setIsShaking(false);
  };

  const handleSubmitDraftTopic = async () => {
    const trimmed = draftTopicName.trim();
    if (!trimmed) {
      triggerEmptyValidation('Please enter a topic name first.');
      return;
    }
    const duplicate = topics.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) {
      triggerEmptyValidation(`A topic named "${duplicate.name}" already exists.`);
      return;
    }

    setCreatingTopic(true);
    setDraftTopicError(null);
    try {
      const created = await onCreateTopic(trimmed);
      setDraftTopicActive(false);
      setDraftTopicName('');
      setDraftTopicError(null);
      setSearchQuery('');
      onNotify(`Created topic "${created.name}".`, 'success');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to create topic. Please try again.';
      triggerEmptyValidation(message);
      onNotify(message, 'error');
    } finally {
      setCreatingTopic(false);
    }
  };

  // Close search dropdown on outside click
  useEffect(() => {
    if (!searchDropdownOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && searchContainerRef.current?.contains(target)) return;
      setSearchDropdownOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [searchDropdownOpen]);

  const {
    qCountByTopic,
    subCountByTopic,
    qCountBySubtopic,
    attemptCountByTopic,
    topicById,
    subtopicsByTopic,
  } = useMemo(() => {
    const qCounts = new Map<string, number>();
    const sCounts = new Map<string, number>();
    const qsCounts = new Map<string, number>();
    const aCounts = new Map<string, number>();
    const tMap = new Map<string, Topic>();
    const sByTopic = new Map<string, Subtopic[]>();

    for (const t of topics) {
      tMap.set(t.id, t);
    }
    for (const q of questions) {
      qCounts.set(q.topicId, (qCounts.get(q.topicId) || 0) + 1);
      if (q.subtopicId) {
        qsCounts.set(q.subtopicId, (qsCounts.get(q.subtopicId) || 0) + 1);
      }
    }
    for (const s of subtopics) {
      sCounts.set(s.topicId, (sCounts.get(s.topicId) || 0) + 1);
      const list = sByTopic.get(s.topicId) || [];
      list.push(s);
      sByTopic.set(s.topicId, list);
    }
    for (const [, list] of sByTopic) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    for (const a of attempts) {
      aCounts.set(a.topicId, (aCounts.get(a.topicId) || 0) + 1);
    }

    return {
      qCountByTopic: qCounts,
      subCountByTopic: sCounts,
      qCountBySubtopic: qsCounts,
      attemptCountByTopic: aCounts,
      topicById: tMap,
      subtopicsByTopic: sByTopic,
    };
  }, [topics, questions, subtopics, attempts]);

  const searchResults = useMemo(() => {
    const normalizedQuery = searchQuery.toLowerCase().trim();
    if (!normalizedQuery) {
      return {
        normalizedQuery: '',
        matchedTopics: [] as Topic[],
        matchedSubtopics: [] as Array<{
          subtopic: Subtopic;
          parentTopic: Topic | undefined;
          questionCount: number;
          fromParentTopic: boolean;
        }>,
        matchedQuestions: [] as Array<{
          question: Question;
          parentTopic: Topic | undefined;
          subtopic: Subtopic | undefined;
        }>,
        totalQuestionMatches: 0,
        matchedTopicIdSet: new Set<string>(),
      };
    }

    const subtopicById = new Map(subtopics.map((s) => [s.id, s]));

    const matchedTopics = topics
      .filter((topic) => topic.name.toLowerCase().trim().includes(normalizedQuery))
      .sort((a, b) => a.name.localeCompare(b.name));

    const matchedTopicIdSet = new Set(matchedTopics.map((t) => t.id));
    const addedSubtopicIds = new Set<string>();
    const matchedSubtopics: Array<{
      subtopic: Subtopic;
      parentTopic: Topic | undefined;
      questionCount: number;
      fromParentTopic: boolean;
    }> = [];

    // 1. Direct subtopic name matches
    const directSubtopics = subtopics
      .filter((sub) => sub.name.toLowerCase().trim().includes(normalizedQuery))
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const sub of directSubtopics) {
      addedSubtopicIds.add(sub.id);
      matchedTopicIdSet.add(sub.topicId);
      matchedSubtopics.push({
        subtopic: sub,
        parentTopic: topicById.get(sub.topicId),
        questionCount: qCountBySubtopic.get(sub.id) || 0,
        fromParentTopic: false,
      });
    }

    // 2. Also include all subtopics belonging to matched parent topics
    for (const topic of matchedTopics) {
      const childSubs = subtopicsByTopic.get(topic.id) || [];
      for (const sub of childSubs) {
        if (addedSubtopicIds.has(sub.id)) continue;
        addedSubtopicIds.add(sub.id);
        matchedSubtopics.push({
          subtopic: sub,
          parentTopic: topic,
          questionCount: qCountBySubtopic.get(sub.id) || 0,
          fromParentTopic: true,
        });
      }
    }

    // 3. Matching questions (question text or options)
    const allMatchedQuestions = questions.filter((q) => {
      const qTarget = `${q.questionPlainText || ''} ${q.options.A || ''} ${q.options.B || ''} ${q.options.C || ''} ${q.options.D || ''}`
        .toLowerCase()
        .trim();
      return qTarget.includes(normalizedQuery);
    });

    for (const q of allMatchedQuestions) {
      matchedTopicIdSet.add(q.topicId);
    }

    const matchedQuestions = allMatchedQuestions.slice(0, 8).map((q) => ({
      question: q,
      parentTopic: topicById.get(q.topicId),
      subtopic: subtopicById.get(q.subtopicId),
    }));

    return {
      normalizedQuery,
      matchedTopics,
      matchedSubtopics,
      matchedQuestions,
      totalQuestionMatches: allMatchedQuestions.length,
      matchedTopicIdSet,
    };
  }, [searchQuery, topics, subtopics, questions, topicById, subtopicsByTopic, qCountBySubtopic]);

  const filteredTopics = useMemo(() => {
    const query = searchResults.normalizedQuery;
    return topics
      .filter((topic) => !query || searchResults.matchedTopicIdSet.has(topic.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((topic) => ({
        topic,
        questionCount: qCountByTopic.get(topic.id) || 0,
        subtopicCount: subCountByTopic.get(topic.id) || 0,
        attemptCount: attemptCountByTopic.get(topic.id) || 0,
      }));
  }, [topics, searchResults, qCountByTopic, subCountByTopic, attemptCountByTopic]);

  const handleSelectSearchTopic = (topicId: string) => {
    setSearchDropdownOpen(false);
    setSearchQuery('');
    onOpenTopicInManager(topicId);
  };

  const handleSelectSearchSubtopic = (topicId: string, subtopicId: string) => {
    setSearchDropdownOpen(false);
    setSearchQuery('');
    onOpenTopicInManager(topicId, subtopicId);
  };

  const handleConfirmDeleteTopic = async () => {
    if (!pendingDeleteTopic) return;
    const target = pendingDeleteTopic.topic;
    setDeletingTopicId(target.id);
    try {
      await onDeleteTopic(target.id);
      setPendingDeleteTopic(null);
      onNotify(`Moved topic "${target.name}" to Trash. You can restore it within 24 hours.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : `Failed to delete topic "${target.name}".`,
        'error'
      );
    } finally {
      setDeletingTopicId(null);
    }
  };

  return (
    <div className="space-y-7">
      {/* 1. Search Bar at the Very Top */}
      <section ref={searchContainerRef} aria-label="Search topics, subtopics, and questions" className="relative">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (searchQuery.trim()) setSearchDropdownOpen(true);
            }}
            onChange={(e) => {
              const value = e.target.value;
              setSearchQuery(value);
              setSearchDropdownOpen(value.trim().length > 0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchDropdownOpen(false);
              }
            }}
            placeholder="Search topics, subtopics, or questions..."
            role="combobox"
            aria-autocomplete="list"
            aria-label="Search topics, subtopics, and questions"
            aria-expanded={searchDropdownOpen && searchResults.normalizedQuery.length > 0}
            aria-controls="home-search-results-dropdown"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-12 pr-11 py-3.5 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchDropdownOpen(false);
              }}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Grouped Search Results Dropdown */}
        {searchDropdownOpen && searchResults.normalizedQuery.length > 0 && (
          <div
            id="home-search-results-dropdown"
            role="listbox"
            aria-label="Search results"
            className="absolute left-0 right-0 top-full z-30 mt-2 max-h-[min(70vh,460px)] overflow-y-auto clean-scroll rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800"
          >
            {searchResults.matchedTopics.length === 0 &&
            searchResults.matchedSubtopics.length === 0 &&
            searchResults.matchedQuestions.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No topics, subtopics, or questions found matching &ldquo;{searchQuery.trim()}&rdquo;.
              </div>
            ) : (
              <>
                {searchResults.matchedTopics.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Topics ({searchResults.matchedTopics.length})
                    </p>
                    <div className="space-y-0.5">
                      {searchResults.matchedTopics.map((topic) => {
                        const qCount = qCountByTopic.get(topic.id) || 0;
                        const sCount = subCountByTopic.get(topic.id) || 0;
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => handleSelectSearchTopic(topic.id)}
                            className="w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FolderOpen className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                  {topic.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  {qCount} {qCount === 1 ? 'question' : 'questions'}
                                  {sCount > 0 && ` · ${sCount} ${sCount === 1 ? 'subtopic' : 'subtopics'}`}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/70 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                                Topic
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {searchResults.matchedSubtopics.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Subtopics ({searchResults.matchedSubtopics.length})
                    </p>
                    <div className="space-y-0.5">
                      {searchResults.matchedSubtopics.map(
                        ({ subtopic, parentTopic, questionCount, fromParentTopic }) => (
                          <button
                            key={subtopic.id}
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => handleSelectSearchSubtopic(subtopic.topicId, subtopic.id)}
                            className="w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FolderTree className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                  {subtopic.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                                  {parentTopic ? `in ${parentTopic.name}` : 'Parent topic'}
                                  {' · '}
                                  {questionCount} {questionCount === 1 ? 'question' : 'questions'}
                                  {fromParentTopic && ' · from matched topic'}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                Subtopic
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                            </div>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}

                {searchResults.matchedQuestions.length > 0 && (
                  <div className="p-2">
                    <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Questions ({searchResults.totalQuestionMatches}
                      {searchResults.totalQuestionMatches > searchResults.matchedQuestions.length
                        ? `, showing ${searchResults.matchedQuestions.length}`
                        : ''}
                      )
                    </p>
                    <div className="space-y-0.5">
                      {searchResults.matchedQuestions.map(({ question, parentTopic, subtopic }) => (
                        <button
                          key={question.id}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onClick={() =>
                            handleSelectSearchSubtopic(question.topicId, question.subtopicId)
                          }
                          className="w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-1">
                                {question.questionPlainText || 'Image-based question'}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {parentTopic?.name || 'Topic'}
                                {subtopic ? ` › ${subtopic.name}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              Question
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* 2. Topic Cards Grid (Desktop: 4, Tablet: 2, Mobile: 1) */}
      <section aria-label="Available topics">
        {filteredTopics.length === 0 && !draftTopicActive ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-14 text-center">
            <FolderOpen className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
              {topics.length === 0
                ? 'No topics yet. Add your first topic below to get started.'
                : `No results found matching "${searchQuery.trim()}".`}
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchDropdownOpen(false);
                }}
                className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Clear Search
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredTopics.map(({ topic, questionCount, subtopicCount, attemptCount }) => (
              <article
                key={topic.id}
                className="flex h-full flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenTopicInManager(topic.id)}
                      className="min-w-0 flex-1 text-left text-base font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors line-clamp-2 cursor-pointer"
                    >
                      {topic.name}
                    </button>
                    <button
                      type="button"
                      disabled={deletingTopicId === topic.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingDeleteTopic({
                          topic,
                          questionCount,
                          subtopicCount,
                          attemptCount,
                        });
                      }}
                      aria-label={`Delete topic ${topic.name}`}
                      title={`Delete ${topic.name}`}
                      className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {questionCount} {questionCount === 1 ? 'question' : 'questions'}
                    </span>
                    {subtopicCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {subtopicCount} {subtopicCount === 1 ? 'subtopic' : 'subtopics'}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={questionCount === 0}
                  onClick={() => onStartTest(topic.id, null)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 px-4 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Start Test
                </button>
              </article>
            ))}

            {draftTopicActive && (
              <article
                ref={draftCardRef}
                aria-label="New topic card"
                className={`flex h-full flex-col justify-between rounded-xl border-2 bg-white dark:bg-slate-900 p-5 transition-colors ${
                  draftTopicError
                    ? 'border-red-500 dark:border-red-500 ring-2 ring-red-500/20'
                    : 'border-blue-500 dark:border-blue-500 ring-2 ring-blue-500/15'
                } ${isShaking ? 'animate-input-shake' : ''}`}
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSubmitDraftTopic();
                  }}
                  className="flex h-full flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="inline-new-topic-input"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        New Topic Name
                      </label>
                      <button
                        type="button"
                        disabled={creatingTopic}
                        onClick={handleCancelDraftTopic}
                        aria-label="Cancel new topic"
                        title="Cancel"
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      ref={draftInputRef}
                      id="inline-new-topic-input"
                      type="text"
                      value={draftTopicName}
                      disabled={creatingTopic}
                      onChange={(e) => {
                        setDraftTopicName(e.target.value);
                        if (draftTopicError) setDraftTopicError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          handleCancelDraftTopic();
                        }
                      }}
                      placeholder="Enter topic name..."
                      aria-invalid={Boolean(draftTopicError)}
                      aria-describedby={draftTopicError ? 'inline-new-topic-error' : undefined}
                      autoFocus
                      className={`w-full rounded-lg border bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                        draftTopicError
                          ? 'border-red-500 focus:border-red-500 focus:ring-red-500/25'
                          : 'border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:ring-blue-500/20'
                      }`}
                    />
                    {draftTopicError && (
                      <p
                        id="inline-new-topic-error"
                        role="alert"
                        className="text-xs font-medium text-red-600 dark:text-red-400"
                      >
                        {draftTopicError}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={creatingTopic}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                  >
                    {creatingTopic ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Create Topic
                      </>
                    )}
                  </button>
                </form>
              </article>
            )}
          </div>
        )}
      </section>

      {/* 3. Add Topic Button */}
      <section className="flex justify-center pt-1">
        <button
          ref={addTopicBtnRef}
          type="button"
          onClick={handleOpenDraftTopic}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4.5 w-4.5" />
          Add Topic
        </button>
      </section>

      {/* Move Topic to Trash Confirmation Popup */}
      <ConfirmDialog
        open={pendingDeleteTopic !== null}
        title={pendingDeleteTopic ? `Move "${pendingDeleteTopic.topic.name}" to Trash?` : 'Move topic to Trash?'}
        description="This topic will be moved to Trash and kept for 24 hours before being permanently deleted automatically. You can restore it anytime from the Trash menu."
        details={
          pendingDeleteTopic
            ? `${pendingDeleteTopic.subtopicCount} ${pendingDeleteTopic.subtopicCount === 1 ? 'subtopic' : 'subtopics'} · ${pendingDeleteTopic.questionCount} ${pendingDeleteTopic.questionCount === 1 ? 'question' : 'questions'} · ${pendingDeleteTopic.attemptCount} ${pendingDeleteTopic.attemptCount === 1 ? 'attempt' : 'attempts'}`
            : undefined
        }
        confirmLabel={deletingTopicId ? 'Moving...' : 'Move to Trash'}
        variant="danger"
        onConfirm={() => void handleConfirmDeleteTopic()}
        onCancel={() => {
          if (!deletingTopicId) setPendingDeleteTopic(null);
        }}
      />
    </div>
  );
}
