'use client';

import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Play,
  Search,
  X,
  ArrowRightLeft,
  Check,
  Image as ImageIcon,
} from 'lucide-react';
import { OPTION_KEYS, type Question, type Subtopic, type Topic } from '@/lib/types';
import { ConfirmDialog } from './ConfirmDialog';
import { SafeRichText } from './SafeRichText';
import { StoredImageView } from './StoredImageView';

interface TopicsManagerProps {
  topics: Topic[];
  subtopics: Subtopic[];
  questions: Question[];
  initialTopicId?: string | null;
  initialSubtopicId?: string | null;
  onCreateTopic: (name: string, description?: string) => Promise<Topic>;
  onRenameTopic: (topicId: string, name: string, description?: string) => Promise<void>;
  onDeleteTopic: (topicId: string) => Promise<void>;
  onCreateSubtopic: (topicId: string, name: string) => Promise<Subtopic>;
  onRenameSubtopic: (subtopicId: string, name: string) => Promise<void>;
  onDeleteSubtopic: (subtopicId: string) => Promise<void>;
  onEditQuestion: (question: Question) => void;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onMoveQuestions: (questionIds: string[], targetTopicId: string, targetSubtopicId: string) => Promise<void>;
  onAddQuestionIn: (topicId: string, subtopicId?: string) => void;
  onStartTest: (topicId: string, subtopicId: string | null) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function TopicsManager({
  topics,
  subtopics,
  questions,
  initialTopicId,
  initialSubtopicId,
  onCreateTopic,
  onRenameTopic,
  onDeleteTopic,
  onCreateSubtopic,
  onRenameSubtopic,
  onDeleteSubtopic,
  onEditQuestion,
  onDeleteQuestion,
  onMoveQuestions,
  onAddQuestionIn,
  onStartTest,
  onNotify,
}: TopicsManagerProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(
    initialTopicId ?? topics[0]?.id ?? null
  );
  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string | null>(
    initialSubtopicId ?? null
  );
  const [questionSearch, setQuestionSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'text' | 'image'>('all');

  // Create / rename topic state
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');
  const [showNewTopic, setShowNewTopic] = useState(false);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editTopicName, setEditTopicName] = useState('');

  // Create / rename subtopic state
  const [newSubName, setNewSubName] = useState('');
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubName, setEditSubName] = useState('');

  // Selection for bulk moving
  const [selectedQIds, setSelectedQIds] = useState<string[]>([]);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTargetTopicId, setMoveTargetTopicId] = useState('');
  const [moveTargetSubId, setMoveTargetSubId] = useState('');

  // Delete confirmations
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'topic'; id: string; name: string; count: number }
    | { kind: 'subtopic'; id: string; name: string; count: number }
    | { kind: 'question'; id: string }
    | null
  >(null);

  const sortedTopics = useMemo(
    () => topics.slice().sort((a, b) => a.name.localeCompare(b.name)),
    [topics]
  );

  const activeTopic = useMemo(
    () => sortedTopics.find((t) => t.id === selectedTopicId) || sortedTopics[0] || null,
    [sortedTopics, selectedTopicId]
  );

  const topicSubtopics = useMemo(() => {
    if (!activeTopic) return [];
    return subtopics
      .filter((s) => s.topicId === activeTopic.id)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [subtopics, activeTopic]);

  const counts = useMemo(() => {
    const byTopic = new Map<string, number>();
    const bySub = new Map<string, number>();
    for (const q of questions) {
      byTopic.set(q.topicId, (byTopic.get(q.topicId) || 0) + 1);
      bySub.set(q.subtopicId, (bySub.get(q.subtopicId) || 0) + 1);
    }
    return { byTopic, bySub };
  }, [questions]);

  const subtopicNameMap = useMemo(
    () => new Map(subtopics.map((s) => [s.id, s.name])),
    [subtopics]
  );

  const filteredQuestions = useMemo(() => {
    if (!activeTopic) return [];
    const term = questionSearch.toLowerCase().trim();
    const activeTopicName = activeTopic.name;
    return questions
      .filter((q) => {
        if (q.topicId !== activeTopic.id) return false;
        if (selectedSubtopicId && q.subtopicId !== selectedSubtopicId) return false;
        if (typeFilter !== 'all' && q.type !== typeFilter) return false;
        if (term) {
          const subName = subtopicNameMap.get(q.subtopicId) || '';
          const hay = `${q.questionPlainText} ${q.options.A} ${q.options.B} ${q.options.C} ${q.options.D} ${activeTopicName} ${subName}`
            .toLowerCase()
            .trim();
          if (!hay.includes(term)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [questions, activeTopic, selectedSubtopicId, typeFilter, questionSearch, subtopicNameMap]);

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTopicName.trim();
    if (!trimmed) return;
    if (topics.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
      onNotify(`Topic "${trimmed}" already exists.`, 'error');
      return;
    }
    const created = await onCreateTopic(trimmed, newTopicDesc.trim() || undefined);
    setNewTopicName('');
    setNewTopicDesc('');
    setShowNewTopic(false);
    setSelectedTopicId(created.id);
    setSelectedSubtopicId(null);
    onNotify(`Created topic "${created.name}".`, 'success');
  };

  const handleAddSubtopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic) return;
    const trimmed = newSubName.trim();
    if (!trimmed) return;
    if (topicSubtopics.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      onNotify(`Subtopic "${trimmed}" already exists under ${activeTopic.name}.`, 'error');
      return;
    }
    await onCreateSubtopic(activeTopic.id, trimmed);
    setNewSubName('');
    onNotify(`Created subtopic "${trimmed}".`, 'success');
  };

  const openMoveModal = (ids: string[]) => {
    setSelectedQIds(ids);
    const defaultTargetTopic = sortedTopics[0]?.id || '';
    setMoveTargetTopicId(defaultTargetTopic);
    const firstSub = subtopics.find((s) => s.topicId === defaultTargetTopic);
    setMoveTargetSubId(firstSub?.id || '');
    setMoveOpen(true);
  };

  const moveTargetSubtopics = useMemo(
    () =>
      subtopics
        .filter((s) => s.topicId === moveTargetTopicId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [subtopics, moveTargetTopicId]
  );

  const handleConfirmMove = async () => {
    if (!moveTargetTopicId || !moveTargetSubId || selectedQIds.length === 0) {
      onNotify('Choose a destination topic and subtopic.', 'error');
      return;
    }
    await onMoveQuestions(selectedQIds, moveTargetTopicId, moveTargetSubId);
    setMoveOpen(false);
    setSelectedQIds([]);
    onNotify('Questions moved successfully.', 'success');
  };

  const toggleSelectQ = (id: string) => {
    setSelectedQIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allFilteredSelected =
    filteredQuestions.length > 0 &&
    filteredQuestions.every((q) => selectedQIds.includes(q.id));

  return (
    <div className="space-y-5">
      {showNewTopic && (
        <form
          onSubmit={handleAddTopic}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row gap-3"
        >
          <input
            type="text"
            value={newTopicName}
            onChange={(e) => setNewTopicName(e.target.value)}
            placeholder="Topic name (e.g., Geography)"
            required
            autoFocus
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
          />
          <input
            type="text"
            value={newTopicDesc}
            onChange={(e) => setNewTopicDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap"
            >
              Create Topic
            </button>
            <button
              type="button"
              onClick={() => setShowNewTopic(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {sortedTopics.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No topics created yet. Click &ldquo;New Topic&rdquo; to start structuring your question bank.
          </p>
          <button
            type="button"
            onClick={() => setShowNewTopic((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Topic
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left sidebar: Topics list */}
          <aside className="lg:col-span-4 xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="mb-2 flex items-center justify-between gap-2 px-1.5 pt-1">
              <button
                type="button"
                onClick={() => setShowNewTopic((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New Topic
              </button>
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                All Topics ({sortedTopics.length})
              </h2>
            </div>
            <ul className="space-y-0.5">
              {sortedTopics.map((topic) => {
                const isActive = activeTopic?.id === topic.id;
                const qCount = counts.byTopic.get(topic.id) || 0;
                const sCount = subtopics.filter((s) => s.topicId === topic.id).length;

                return (
                  <li key={topic.id}>
                    {editingTopicId === topic.id ? (
                      <div className="flex items-center gap-1.5 p-1.5">
                        <input
                          type="text"
                          value={editTopicName}
                          onChange={(e) => setEditTopicName(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && editTopicName.trim()) {
                              void onRenameTopic(topic.id, editTopicName.trim());
                              setEditingTopicId(null);
                            }
                            if (e.key === 'Escape') setEditingTopicId(null);
                          }}
                          className="flex-1 min-w-0 rounded-md border border-blue-400 bg-white dark:bg-slate-950 px-2 py-1 text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editTopicName.trim()) {
                              void onRenameTopic(topic.id, editTopicName.trim());
                            }
                            setEditingTopicId(null);
                          }}
                          className="p-1.5 rounded-md bg-blue-600 text-white"
                          aria-label="Save topic name"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div
                        className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 transition-colors ${
                          isActive
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTopicId(topic.id);
                            setSelectedSubtopicId(null);
                            setSelectedQIds([]);
                          }}
                          className="flex-1 min-w-0 text-left"
                        >
                          <span className="block text-sm font-medium truncate">{topic.name}</span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {qCount} Q · {sCount} sub
                          </span>
                        </button>
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTopicId(topic.id);
                              setEditTopicName(topic.name);
                            }}
                            title="Rename topic"
                            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'topic',
                                id: topic.id,
                                name: topic.name,
                                count: qCount,
                              })
                            }
                            title="Delete topic"
                            className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Right main panel: Subtopics & Questions */}
          {activeTopic && (
            <div className="lg:col-span-8 xl:col-span-9 space-y-5 min-w-0">
              {/* Topic header & Subtopic management */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      {activeTopic.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {counts.byTopic.get(activeTopic.id) || 0} total questions · {topicSubtopics.length} subtopics
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAddQuestionIn(activeTopic.id, selectedSubtopicId || undefined)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Question Here
                    </button>
                    <button
                      type="button"
                      disabled={(selectedSubtopicId ? counts.bySub.get(selectedSubtopicId) : counts.byTopic.get(activeTopic.id)) === 0 || (!selectedSubtopicId && !(counts.byTopic.get(activeTopic.id)))}
                      onClick={() => onStartTest(activeTopic.id, selectedSubtopicId)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap disabled:cursor-not-allowed"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {selectedSubtopicId ? 'Test Subtopic' : 'Test Full Topic'}
                    </button>
                  </div>
                </div>

                {/* Subtopics filter & inline creator */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubtopicId(null);
                        setSelectedQIds([]);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap tabular-nums ${
                        selectedSubtopicId === null
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                      }`}
                    >
                      All ({counts.byTopic.get(activeTopic.id) || 0})
                    </button>
                    {topicSubtopics.map((sub) => {
                      const subCount = counts.bySub.get(sub.id) || 0;
                      const isSubSelected = selectedSubtopicId === sub.id;

                      if (editingSubId === sub.id) {
                        return (
                          <div key={sub.id} className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              value={editSubName}
                              onChange={(e) => setEditSubName(e.target.value)}
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && editSubName.trim()) {
                                  void onRenameSubtopic(sub.id, editSubName.trim());
                                  setEditingSubId(null);
                                }
                                if (e.key === 'Escape') setEditingSubId(null);
                              }}
                              className="w-36 rounded-md border border-blue-400 bg-white dark:bg-slate-950 px-2 py-1 text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (editSubName.trim()) void onRenameSubtopic(sub.id, editSubName.trim());
                                setEditingSubId(null);
                              }}
                              className="rounded p-1 bg-blue-600 text-white"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div key={sub.id} className="inline-flex items-center rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSubtopicId(sub.id);
                              setSelectedQIds([]);
                            }}
                            className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                              isSubSelected
                                ? 'bg-violet-600 text-white'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                            }`}
                          >
                            {sub.name} ({subCount})
                          </button>
                          <button
                            type="button"
                            title="Rename subtopic"
                            onClick={() => {
                              setEditingSubId(sub.id);
                              setEditSubName(sub.name);
                            }}
                            className="px-1.5 py-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="Delete subtopic"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'subtopic',
                                id: sub.id,
                                name: sub.name,
                                count: subCount,
                              })
                            }
                            className="pr-2 pl-0.5 py-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <form onSubmit={handleAddSubtopic} className="flex items-center gap-2 max-w-md">
                    <input
                      type="text"
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      placeholder={`Add new subtopic under ${activeTopic.name}...`}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Subtopic
                    </button>
                  </form>
                </div>
              </section>

              {/* Questions toolbar & list */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={questionSearch}
                      onChange={(e) => setQuestionSearch(e.target.value)}
                      placeholder="Filter questions in this view..."
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-8 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                    />
                    {questionSearch && (
                      <button
                        type="button"
                        onClick={() => setQuestionSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value as 'all' | 'text' | 'image')}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                    >
                      <option value="all">All Types</option>
                      <option value="text">Text Only</option>
                      <option value="image">Image Questions</option>
                    </select>
                  </div>
                </div>

                {/* Bulk action bar */}
                {filteredQuestions.length > 0 && (
                  <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={() => {
                          if (allFilteredSelected) {
                            setSelectedQIds([]);
                          } else {
                            setSelectedQIds(filteredQuestions.map((q) => q.id));
                          }
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="tabular-nums">
                        {selectedQIds.length > 0
                          ? `${selectedQIds.length} selected`
                          : `Select all (${filteredQuestions.length})`}
                      </span>
                    </label>
                    {selectedQIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openMoveModal(selectedQIds)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 hover:bg-violet-700 px-3 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Move Selected
                      </button>
                    )}
                  </div>
                )}

                {filteredQuestions.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No questions match this selection.
                    </p>
                    <button
                      type="button"
                      onClick={() => onAddQuestionIn(activeTopic.id, selectedSubtopicId || undefined)}
                      className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <Plus className="h-4 w-4" />
                      Add a question here
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredQuestions.map((q, idx) => {
                      const isChecked = selectedQIds.includes(q.id);
                      return (
                        <li key={q.id} className="p-5 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectQ(q.id)}
                              aria-label={`Select question ${idx + 1}`}
                              className="mt-1 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="flex-1 min-w-0 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  Q{idx + 1} · {subtopicNameMap.get(q.subtopicId) || 'Uncategorized'}
                                  {q.type === 'image' && (
                                    <span className="inline-flex items-center gap-1 ml-2 text-violet-600 dark:text-violet-400">
                                      <ImageIcon className="h-3 w-3" />
                                      Image
                                    </span>
                                  )}
                                  {' · '}
                                  <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
                                    Ans: {q.correctAnswer}
                                  </span>
                                </p>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openMoveModal([q.id])}
                                    title="Move question"
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                                  >
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                    Move
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onEditQuestion(q)}
                                    title="Edit question"
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget({ kind: 'question', id: q.id })}
                                    title="Delete question"
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete
                                  </button>
                                </div>
                              </div>

                              <SafeRichText html={q.questionText} className="text-sm font-medium" />
                              {(q.questionImageUrl || q.questionImageId) && (
                                <StoredImageView
                                  imageUrl={q.questionImageUrl}
                                  imageId={q.questionImageId}
                                  alt="Question diagram"
                                  maxHeightClass="max-h-40"
                                />
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-slate-400 pt-1">
                                {OPTION_KEYS.map((k) => {
                                  const optImg = q.optionImageUrls?.[k];
                                  return (
                                    <div
                                      key={k}
                                      className={`flex items-center gap-1.5 truncate ${
                                        q.correctAnswer === k
                                          ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                          : ''
                                      }`}
                                    >
                                      <span className="font-mono shrink-0">{k}.</span>
                                      <span className="truncate">{q.options[k]}</span>
                                      {optImg && (
                                        <ImageIcon
                                          className="h-3 w-3 shrink-0 text-violet-500"
                                          aria-label={`Option ${k} has an image`}
                                        />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* Move Questions Modal */}
      {moveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          onClick={() => setMoveOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Move {selectedQIds.length} {selectedQIds.length === 1 ? 'Question' : 'Questions'}
              </h3>
              <button
                type="button"
                onClick={() => setMoveOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Destination Topic
                </label>
                <select
                  value={moveTargetTopicId}
                  onChange={(e) => {
                    const nextT = e.target.value;
                    setMoveTargetTopicId(nextT);
                    const nextFirstSub = subtopics.find((s) => s.topicId === nextT);
                    setMoveTargetSubId(nextFirstSub?.id || '');
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {sortedTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Destination Subtopic
                </label>
                <select
                  value={moveTargetSubId}
                  onChange={(e) => setMoveTargetSubId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {moveTargetSubtopics.length === 0 ? (
                    <option value="">No subtopics in this topic yet</option>
                  ) : (
                    moveTargetSubtopics.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMoveOpen(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!moveTargetTopicId || !moveTargetSubId}
                onClick={() => void handleConfirmMove()}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white"
              >
                Move Here
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'topic'
            ? `Move "${deleteTarget.name}" to Trash?`
            : deleteTarget?.kind === 'subtopic'
              ? `Move "${deleteTarget.name}" to Trash?`
              : 'Delete this question?'
        }
        description={
          deleteTarget?.kind === 'topic'
            ? `This moves the topic (along with its subtopics and ${deleteTarget.count} linked questions) to Trash. You can restore it within 24 hours before automatic permanent deletion.`
            : deleteTarget?.kind === 'subtopic'
              ? `This moves the subtopic (${deleteTarget.count} linked questions) to Trash. You can restore it within 24 hours before automatic permanent deletion.`
              : 'This removes the question from your library. Past test attempt snapshots will remain intact.'
        }
        confirmLabel={deleteTarget?.kind === 'question' ? 'Delete' : 'Move to Trash'}
        variant="danger"
        onConfirm={async () => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target.kind === 'topic') {
            await onDeleteTopic(target.id);
            if (selectedTopicId === target.id) {
              setSelectedTopicId(null);
              setSelectedSubtopicId(null);
            }
            onNotify(`Moved topic "${target.name}" to Trash.`, 'success');
          } else if (target.kind === 'subtopic') {
            await onDeleteSubtopic(target.id);
            if (selectedSubtopicId === target.id) setSelectedSubtopicId(null);
            onNotify(`Moved subtopic "${target.name}" to Trash.`, 'success');
          } else {
            await onDeleteQuestion(target.id);
            setSelectedQIds((prev) => prev.filter((id) => id !== target.id));
            onNotify('Question deleted.', 'success');
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
