'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import type {
  ActiveTestSession,
  AttemptResponse,
  OptionKey,
  Question,
  Subtopic,
  TestAttempt,
  TestConfig,
  Topic,
  TrashItem,
} from '@/lib/types';
import { generateId } from '@/lib/sanitize';
import {
  clearSavedActiveSession,
  loadActiveSession,
  saveActiveSession,
} from '@/lib/db';
import {
  isTrashItemExpired,
  loadTrashItems,
  saveTrashItems,
} from '@/lib/trash';
import {
  ApiError,
  apiCreateQuestion,
  apiCreateSubtopic,
  apiCreateTopic,
  apiDeleteAttempt,
  apiDeleteQuestion,
  apiDeleteSubtopic,
  apiDeleteTopic,
  apiGetAttemptDetails,
  apiMoveQuestions,
  apiStartQuiz,
  apiSubmitQuiz,
  apiUpdateQuestion,
  apiUpdateSubtopic,
  apiUpdateTopic,
  fetchWorkspace,
  type SaveQuestionInput,
} from '@/lib/api-client';
import {
  APP_ROUTES,
  buildAttemptResultUrl,
  buildTopicsUrl,
} from '@/lib/routes';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error';
}

export interface AttemptDetails {
  attempt: TestAttempt;
  responses: AttemptResponse[];
}

export interface SubmitQuizPayload {
  config: TestConfig;
  questionIds: string[];
  optionOrders: Record<string, OptionKey[]>;
  answers: Record<string, OptionKey | null>;
  markedForReview: Record<string, boolean>;
  startedAt: number;
  elapsedSeconds: number;
  timedOut: boolean;
}

interface WorkspaceContextValue {
  loading: boolean;
  supabaseNotConfigured: boolean;
  loadError: string | null;
  topics: Topic[];
  subtopics: Subtopic[];
  questions: Question[];
  attempts: TestAttempt[];
  trashItems: TrashItem[];
  activeSession: ActiveTestSession | null;
  savedSession: ActiveTestSession | null;
  toasts: ToastMessage[];
  testConfigOpen: boolean;
  configTopic: Topic | null;
  configSubtopicId: string | null;
  notify: (text: string, tone?: 'success' | 'error') => void;
  retryConnection: () => Promise<void>;
  handleCreateTopic: (name: string, description?: string) => Promise<Topic>;
  handleRenameTopic: (topicId: string, name: string, description?: string) => Promise<void>;
  handleDeleteTopic: (topicId: string) => Promise<void>;
  handleCreateSubtopic: (topicId: string, name: string) => Promise<Subtopic>;
  handleRenameSubtopic: (subtopicId: string, name: string) => Promise<void>;
  handleDeleteSubtopic: (subtopicId: string) => Promise<void>;
  handleRestoreTrashItem: (item: TrashItem) => void;
  handlePermanentlyDeleteTrashItem: (item: TrashItem) => Promise<void>;
  runTrashCleanup: () => Promise<number>;
  handleSaveQuestion: (payload: SaveQuestionInput, existingId: string | null) => Promise<void>;
  handleDeleteQuestion: (questionId: string) => Promise<void>;
  handleMoveQuestions: (
    questionIds: string[],
    targetTopicId: string,
    targetSubtopicId: string
  ) => Promise<void>;
  openTestConfig: (topicId: string, subtopicId: string | null) => void;
  closeTestConfig: () => void;
  handleStartTest: (config: TestConfig) => Promise<void>;
  handleSubmitTest: (payload: SubmitQuizPayload) => Promise<void>;
  resumeSavedSession: () => void;
  discardSavedSession: () => void;
  exitQuizWithoutSubmit: () => void;
  getAttemptDetails: (attemptId: string) => Promise<AttemptDetails>;
  getCachedAttemptDetails: (attemptId: string) => AttemptDetails | null;
  handleDeleteAttempt: (attemptId: string) => Promise<void>;
  handleExportSnapshot: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [supabaseNotConfigured, setSupabaseNotConfigured] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rawTopics, setRawTopics] = useState<Topic[]>([]);
  const [rawSubtopics, setRawSubtopics] = useState<Subtopic[]>([]);
  const [rawQuestions, setRawQuestions] = useState<Question[]>([]);
  const [rawAttempts, setRawAttempts] = useState<TestAttempt[]>([]);
  const [trashItems, setTrashItems] = useState<TrashItem[]>([]);

  const [testConfigOpen, setTestConfigOpen] = useState(false);
  const [configTopicId, setConfigTopicId] = useState<string | null>(null);
  const [configSubtopicId, setConfigSubtopicId] = useState<string | null>(null);

  const [activeSession, setActiveSession] = useState<ActiveTestSession | null>(null);
  const [savedSession, setSavedSession] = useState<ActiveTestSession | null>(null);
  const [attemptCache, setAttemptCache] = useState<Record<string, AttemptDetails>>({});
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const trashItemsRef = useRef<TrashItem[]>([]);
  const cleanupInFlightRef = useRef(false);
  const rawTopicsRef = useRef<Topic[]>([]);
  const rawSubtopicsRef = useRef<Subtopic[]>([]);

  useEffect(() => {
    trashItemsRef.current = trashItems;
  }, [trashItems]);

  useEffect(() => {
    rawTopicsRef.current = rawTopics;
  }, [rawTopics]);

  useEffect(() => {
    rawSubtopicsRef.current = rawSubtopics;
  }, [rawSubtopics]);

  const notify = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const persistTrash = useCallback((next: TrashItem[]) => {
    trashItemsRef.current = next;
    setTrashItems(next);
    saveTrashItems(next);
  }, []);

  const purgeRawTopic = useCallback((topicId: string) => {
    setRawTopics((prev) => prev.filter((t) => t.id !== topicId));
    setRawSubtopics((prev) => prev.filter((s) => s.topicId !== topicId));
    setRawQuestions((prev) => prev.filter((q) => q.topicId !== topicId));
    setRawAttempts((prev) => prev.filter((a) => a.topicId !== topicId));
    setAttemptCache((prev) => {
      const next: Record<string, AttemptDetails> = {};
      for (const [id, entry] of Object.entries(prev)) {
        if (entry.attempt.topicId !== topicId) next[id] = entry;
      }
      return next;
    });
  }, []);

  const purgeRawSubtopic = useCallback((subtopicId: string) => {
    setRawSubtopics((prev) => prev.filter((s) => s.id !== subtopicId));
    setRawQuestions((prev) =>
      prev.map((q) => (q.subtopicId === subtopicId ? { ...q, subtopicId: '' } : q))
    );
  }, []);

  const performTrashCleanup = useCallback(
    async (
      currentTrash: TrashItem[],
      currentTopics: Topic[],
      currentSubtopics: Subtopic[]
    ): Promise<number> => {
      if (cleanupInFlightRef.current || currentTrash.length === 0) return 0;
      cleanupInFlightRef.current = true;

      try {
        const topicIdSet = new Set(currentTopics.map((t) => t.id));
        const subtopicIdSet = new Set(currentSubtopics.map((s) => s.id));
        const now = Date.now();

        const remaining: TrashItem[] = [];
        const expired: TrashItem[] = [];

        for (const item of currentTrash) {
          const existsInDb =
            item.kind === 'topic' ? topicIdSet.has(item.id) : subtopicIdSet.has(item.id);
          if (!existsInDb) {
            // Item was already removed from database externally; drop orphan entry
            continue;
          }
          if (isTrashItemExpired(item, now)) {
            expired.push(item);
          } else {
            remaining.push(item);
          }
        }

        let deletedCount = 0;
        const failedToDelete: TrashItem[] = [];
        const expiredTopicIds = new Set(
          expired.filter((e) => e.kind === 'topic').map((e) => e.id)
        );

        for (const item of expired) {
          // Subtopics under an expired topic are removed by ON DELETE CASCADE
          if (item.kind === 'subtopic' && item.topicId && expiredTopicIds.has(item.topicId)) {
            deletedCount += 1;
            continue;
          }
          try {
            if (item.kind === 'topic') {
              await apiDeleteTopic(item.id);
              purgeRawTopic(item.id);
            } else {
              await apiDeleteSubtopic(item.id);
              purgeRawSubtopic(item.id);
            }
            deletedCount += 1;
          } catch (err) {
            if (err instanceof ApiError && err.status === 404) {
              if (item.kind === 'topic') purgeRawTopic(item.id);
              else purgeRawSubtopic(item.id);
              deletedCount += 1;
            } else {
              failedToDelete.push(item);
            }
          }
        }

        // Also drop remaining subtopics whose parent topic was permanently deleted by expiration
        const finalRemaining = [
          ...remaining.filter(
            (r) => !(r.kind === 'subtopic' && r.topicId && expiredTopicIds.has(r.topicId))
          ),
          ...failedToDelete,
        ];

        if (finalRemaining.length !== currentTrash.length) {
          persistTrash(finalRemaining);
        }

        if (deletedCount > 0) {
          notify(
            `Auto-cleaned ${deletedCount} expired ${deletedCount === 1 ? 'item' : 'items'} from Trash (older than 24 hours).`,
            'success'
          );
        }

        return deletedCount;
      } finally {
        cleanupInFlightRef.current = false;
      }
    },
    [notify, persistTrash, purgeRawSubtopic, purgeRawTopic]
  );

  const runTrashCleanup = useCallback(async (): Promise<number> => {
    return performTrashCleanup(
      trashItemsRef.current,
      rawTopicsRef.current,
      rawSubtopicsRef.current
    );
  }, [performTrashCleanup]);

  const retryConnection = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setSupabaseNotConfigured(false);
    try {
      const data = await fetchWorkspace();
      setRawTopics(data.topics);
      setRawSubtopics(data.subtopics);
      setRawQuestions(data.questions);
      setRawAttempts(data.attempts);

      const storedTrash = loadTrashItems();
      persistTrash(storedTrash);
      await performTrashCleanup(storedTrash, data.topics, data.subtopics);

      const existingSession = loadActiveSession();
      if (existingSession) {
        const trashedTopics = new Set(
          trashItemsRef.current.filter((i) => i.kind === 'topic').map((i) => i.id)
        );
        if (!trashedTopics.has(existingSession.config.topicId)) {
          setSavedSession(existingSession);
        } else {
          clearSavedActiveSession();
          setSavedSession(null);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SUPABASE_NOT_CONFIGURED') {
        setSupabaseNotConfigured(true);
      } else {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Could not connect to the Supabase database.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [performTrashCleanup, persistTrash]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const data = await fetchWorkspace();
        if (!active) return;
        setRawTopics(data.topics);
        setRawSubtopics(data.subtopics);
        setRawQuestions(data.questions);
        setRawAttempts(data.attempts);

        const storedTrash = loadTrashItems();
        persistTrash(storedTrash);
        void performTrashCleanup(storedTrash, data.topics, data.subtopics);

        const existingSession = loadActiveSession();
        if (existingSession) {
          const trashedTopics = new Set(
            storedTrash.filter((i) => i.kind === 'topic').map((i) => i.id)
          );
          if (!trashedTopics.has(existingSession.config.topicId)) {
            setSavedSession(existingSession);
          } else {
            clearSavedActiveSession();
          }
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.code === 'SUPABASE_NOT_CONFIGURED') {
          setSupabaseNotConfigured(true);
        } else {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Could not connect to the Supabase database.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [performTrashCleanup, persistTrash]);

  // Derived active lists (soft-deleted items excluded while still safely stored in Supabase)
  const { topics, subtopics, questions, attempts } = useMemo(() => {
    const trashedTopicIds = new Set(
      trashItems.filter((i) => i.kind === 'topic').map((i) => i.id)
    );
    const trashedSubtopicIds = new Set(
      trashItems.filter((i) => i.kind === 'subtopic').map((i) => i.id)
    );

    const activeTopics = rawTopics.filter((t) => !trashedTopicIds.has(t.id));
    const activeSubtopics = rawSubtopics.filter(
      (s) => !trashedSubtopicIds.has(s.id) && !trashedTopicIds.has(s.topicId)
    );
    const activeQuestions = rawQuestions.filter(
      (q) =>
        !trashedTopicIds.has(q.topicId) &&
        (!q.subtopicId || !trashedSubtopicIds.has(q.subtopicId))
    );
    const activeAttempts = rawAttempts.filter((a) => !trashedTopicIds.has(a.topicId));

    return {
      topics: activeTopics,
      subtopics: activeSubtopics,
      questions: activeQuestions,
      attempts: activeAttempts,
    };
  }, [rawTopics, rawSubtopics, rawQuestions, rawAttempts, trashItems]);

  const handleCreateTopic = useCallback(
    async (name: string, description?: string): Promise<Topic> => {
      try {
        const topic = await apiCreateTopic(name, description);
        setRawTopics((prev) => [...prev, topic]);
        return topic;
      } catch (err) {
        if (err instanceof ApiError && err.code === 'DUPLICATE_TOPIC') {
          const inTrash = trashItemsRef.current.some(
            (i) => i.kind === 'topic' && i.name.toLowerCase() === name.trim().toLowerCase()
          );
          if (inTrash) {
            throw new ApiError(
              `A topic named "${name.trim()}" is currently in Trash. Restore it or delete it permanently first.`,
              'DUPLICATE_TOPIC',
              409
            );
          }
        }
        throw err;
      }
    },
    []
  );

  const handleRenameTopic = useCallback(
    async (topicId: string, name: string, description?: string) => {
      const updated = await apiUpdateTopic(topicId, {
        name,
        ...(description !== undefined ? { description } : {}),
      });
      setRawTopics((prev) => prev.map((t) => (t.id === topicId ? updated : t)));
    },
    []
  );

  // Soft delete topic -> move to Trash with deletedAt timestamp
  const handleDeleteTopic = useCallback(
    async (topicId: string) => {
      const target = rawTopicsRef.current.find((t) => t.id === topicId);
      if (!target) return;

      const questionCount = rawQuestions.filter((q) => q.topicId === topicId).length;
      const subtopicCount = rawSubtopicsRef.current.filter((s) => s.topicId === topicId).length;
      const attemptCount = rawAttempts.filter((a) => a.topicId === topicId).length;

      const entry: TrashItem = {
        id: target.id,
        kind: 'topic',
        name: target.name,
        questionCount,
        subtopicCount,
        attemptCount,
        deletedAt: Date.now(),
      };

      const nextTrash = [
        entry,
        ...trashItemsRef.current.filter((i) => !(i.kind === 'topic' && i.id === target.id)),
      ];
      persistTrash(nextTrash);

      setConfigTopicId((prev) => {
        if (prev === topicId) {
          setTestConfigOpen(false);
          return null;
        }
        return prev;
      });
      setSavedSession((prev) => {
        if (prev?.config.topicId === topicId) {
          clearSavedActiveSession();
          return null;
        }
        return prev;
      });
      setActiveSession((prev) => {
        if (prev?.config.topicId === topicId) {
          clearSavedActiveSession();
          return null;
        }
        return prev;
      });
    },
    [persistTrash, rawAttempts, rawQuestions]
  );

  const handleCreateSubtopic = useCallback(
    async (topicId: string, name: string): Promise<Subtopic> => {
      try {
        const sub = await apiCreateSubtopic(topicId, name);
        setRawSubtopics((prev) => [...prev, sub]);
        return sub;
      } catch (err) {
        if (err instanceof ApiError && err.code === 'DUPLICATE_SUBTOPIC') {
          const inTrash = trashItemsRef.current.some(
            (i) =>
              i.kind === 'subtopic' &&
              i.topicId === topicId &&
              i.name.toLowerCase() === name.trim().toLowerCase()
          );
          if (inTrash) {
            throw new ApiError(
              `A subtopic named "${name.trim()}" is currently in Trash. Restore it or delete it permanently first.`,
              'DUPLICATE_SUBTOPIC',
              409
            );
          }
        }
        throw err;
      }
    },
    []
  );

  const handleRenameSubtopic = useCallback(
    async (subtopicId: string, name: string) => {
      const updated = await apiUpdateSubtopic(subtopicId, name);
      setRawSubtopics((prev) => prev.map((s) => (s.id === subtopicId ? updated : s)));
    },
    []
  );

  // Soft delete subtopic -> move to Trash with deletedAt timestamp
  const handleDeleteSubtopic = useCallback(
    async (subtopicId: string) => {
      const target = rawSubtopicsRef.current.find((s) => s.id === subtopicId);
      if (!target) return;

      const parentTopic = rawTopicsRef.current.find((t) => t.id === target.topicId);
      const questionCount = rawQuestions.filter((q) => q.subtopicId === subtopicId).length;

      const entry: TrashItem = {
        id: target.id,
        kind: 'subtopic',
        name: target.name,
        topicId: target.topicId,
        topicName: parentTopic?.name,
        questionCount,
        deletedAt: Date.now(),
      };

      const nextTrash = [
        entry,
        ...trashItemsRef.current.filter((i) => !(i.kind === 'subtopic' && i.id === target.id)),
      ];
      persistTrash(nextTrash);
    },
    [persistTrash, rawQuestions]
  );

  const handleRestoreTrashItem = useCallback(
    (item: TrashItem) => {
      const current = trashItemsRef.current;
      let restoredParentName: string | null = null;

      const next = current.filter((entry) => {
        if (entry.kind === item.kind && entry.id === item.id) return false;
        // If restoring a subtopic whose parent topic is also in Trash, restore the parent too
        if (
          item.kind === 'subtopic' &&
          item.topicId &&
          entry.kind === 'topic' &&
          entry.id === item.topicId
        ) {
          restoredParentName = entry.name;
          return false;
        }
        return true;
      });

      persistTrash(next);
      if (restoredParentName) {
        notify(
          `Restored "${item.name}" and its parent topic "${restoredParentName}".`,
          'success'
        );
      } else {
        notify(
          `Restored ${item.kind === 'topic' ? 'topic' : 'subtopic'} "${item.name}".`,
          'success'
        );
      }
    },
    [notify, persistTrash]
  );

  const handlePermanentlyDeleteTrashItem = useCallback(
    async (item: TrashItem) => {
      try {
        if (item.kind === 'topic') {
          await apiDeleteTopic(item.id);
          purgeRawTopic(item.id);
        } else {
          await apiDeleteSubtopic(item.id);
          purgeRawSubtopic(item.id);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          if (item.kind === 'topic') purgeRawTopic(item.id);
          else purgeRawSubtopic(item.id);
        } else {
          throw err;
        }
      }

      const next = trashItemsRef.current.filter((entry) => {
        if (entry.kind === item.kind && entry.id === item.id) return false;
        if (item.kind === 'topic' && entry.kind === 'subtopic' && entry.topicId === item.id) {
          return false;
        }
        return true;
      });
      persistTrash(next);
    },
    [persistTrash, purgeRawSubtopic, purgeRawTopic]
  );

  const handleSaveQuestion = useCallback(
    async (payload: SaveQuestionInput, existingId: string | null) => {
      if (existingId) {
        const updated = await apiUpdateQuestion(existingId, payload);
        setRawQuestions((prev) => prev.map((q) => (q.id === existingId ? updated : q)));
        router.push(
          buildTopicsUrl({
            topicId: updated.topicId,
            subtopicId: updated.subtopicId || null,
          })
        );
      } else {
        const created = await apiCreateQuestion(payload);
        setRawQuestions((prev) =>
          prev.some((q) => q.id === created.id)
            ? prev.map((q) => (q.id === created.id ? created : q))
            : [created, ...prev]
        );
      }
    },
    [router]
  );

  const handleDeleteQuestion = useCallback(async (questionId: string) => {
    await apiDeleteQuestion(questionId);
    setRawQuestions((prev) => prev.filter((q) => q.id !== questionId));
  }, []);

  const handleMoveQuestions = useCallback(
    async (questionIds: string[], targetTopicId: string, targetSubtopicId: string) => {
      await apiMoveQuestions(questionIds, targetTopicId, targetSubtopicId || null);
      const idSet = new Set(questionIds);
      const now = Date.now();
      setRawQuestions((prev) =>
        prev.map((q) =>
          idSet.has(q.id)
            ? { ...q, topicId: targetTopicId, subtopicId: targetSubtopicId, updatedAt: now }
            : q
        )
      );
    },
    []
  );

  const openTestConfig = useCallback((topicId: string, subtopicId: string | null) => {
    setConfigTopicId(topicId);
    setConfigSubtopicId(subtopicId);
    setTestConfigOpen(true);
  }, []);

  const closeTestConfig = useCallback(() => {
    setTestConfigOpen(false);
  }, []);

  const handleStartTest = useCallback(
    async (config: TestConfig) => {
      try {
        const newSession = await apiStartQuiz(config);
        saveActiveSession(newSession);
        setTestConfigOpen(false);
        setActiveSession(newSession);
        setSavedSession(null);
        router.push(APP_ROUTES.quiz);
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Could not start the test.',
          'error'
        );
      }
    },
    [notify, router]
  );

  const handleSubmitTest = useCallback(
    async (payload: SubmitQuizPayload) => {
      try {
        const details = await apiSubmitQuiz(payload);
        clearSavedActiveSession();
        setActiveSession(null);
        setSavedSession(null);
        setRawAttempts((prev) => [details.attempt, ...prev]);
        setAttemptCache((prev) => ({
          ...prev,
          [details.attempt.id]: details,
        }));
        notify('Test submitted and saved to Supabase.', 'success');
        router.push(buildAttemptResultUrl(details.attempt.id));
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Failed to submit test. Please retry.',
          'error'
        );
        throw err;
      }
    },
    [notify, router]
  );

  const resumeSavedSession = useCallback(() => {
    const existing = savedSession || loadActiveSession();
    if (!existing) return;
    setActiveSession(existing);
    router.push(APP_ROUTES.quiz);
  }, [router, savedSession]);

  const discardSavedSession = useCallback(() => {
    clearSavedActiveSession();
    setSavedSession(null);
    setActiveSession(null);
    notify('Saved test session discarded.', 'success');
  }, [notify]);

  const exitQuizWithoutSubmit = useCallback(() => {
    setSavedSession(loadActiveSession());
    setActiveSession(null);
    router.push(APP_ROUTES.home);
  }, [router]);

  const getCachedAttemptDetails = useCallback(
    (attemptId: string): AttemptDetails | null => attemptCache[attemptId] ?? null,
    [attemptCache]
  );

  const getAttemptDetails = useCallback(
    async (attemptId: string): Promise<AttemptDetails> => {
      const cached = attemptCache[attemptId];
      if (cached) return cached;
      const details = await apiGetAttemptDetails(attemptId);
      setAttemptCache((prev) => ({ ...prev, [attemptId]: details }));
      return details;
    },
    [attemptCache]
  );

  const handleDeleteAttempt = useCallback(
    async (attemptId: string) => {
      try {
        await apiDeleteAttempt(attemptId);
        setRawAttempts((prev) => prev.filter((a) => a.id !== attemptId));
        setAttemptCache((prev) => {
          const next = { ...prev };
          delete next[attemptId];
          return next;
        });
        notify('Attempt deleted from history.', 'success');
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Could not delete attempt.',
          'error'
        );
      }
    },
    [notify]
  );

  const handleExportSnapshot = useCallback(() => {
    try {
      const data = {
        exportedAt: new Date().toISOString(),
        source: 'supabase',
        topics,
        subtopics,
        questions,
        attempts,
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `prepdesk-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify('Library snapshot exported as JSON.', 'success');
    } catch {
      notify('Failed to export snapshot.', 'error');
    }
  }, [topics, subtopics, questions, attempts, notify]);

  const configTopic = topics.find((t) => t.id === configTopicId) || null;

  return (
    <WorkspaceContext.Provider
      value={{
        loading,
        supabaseNotConfigured,
        loadError,
        topics,
        subtopics,
        questions,
        attempts,
        trashItems,
        activeSession,
        savedSession,
        toasts,
        testConfigOpen,
        configTopic,
        configSubtopicId,
        notify,
        retryConnection,
        handleCreateTopic,
        handleRenameTopic,
        handleDeleteTopic,
        handleCreateSubtopic,
        handleRenameSubtopic,
        handleDeleteSubtopic,
        handleRestoreTrashItem,
        handlePermanentlyDeleteTrashItem,
        runTrashCleanup,
        handleSaveQuestion,
        handleDeleteQuestion,
        handleMoveQuestions,
        openTestConfig,
        closeTestConfig,
        handleStartTest,
        handleSubmitTest,
        resumeSavedSession,
        discardSavedSession,
        exitQuizWithoutSubmit,
        getAttemptDetails,
        getCachedAttemptDetails,
        handleDeleteAttempt,
        handleExportSnapshot,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider.');
  }
  return ctx;
}
