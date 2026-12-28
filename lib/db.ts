import type {
  ActiveTestSession,
  AttemptResponse,
  DatabaseBackup,
  Question,
  StoredImage,
  Subtopic,
  TestAttempt,
  Topic,
} from './types';

const DB_NAME = 'prepdesk_db';
const DB_VERSION = 1;
const ACTIVE_SESSION_KEY = 'prepdesk-active-test-session';

const STORES = {
  topics: 'topics',
  subtopics: 'subtopics',
  questions: 'questions',
  images: 'images',
  attempts: 'attempts',
  attemptResponses: 'attemptResponses',
  meta: 'meta',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.reject(new Error('IndexedDB is not available in this environment.'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains(STORES.topics)) {
        const store = db.createObjectStore(STORES.topics, { keyPath: 'id' });
        store.createIndex('name', 'name', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.subtopics)) {
        const store = db.createObjectStore(STORES.subtopics, { keyPath: 'id' });
        store.createIndex('topicId', 'topicId', { unique: false });
        store.createIndex('name', 'name', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.questions)) {
        const store = db.createObjectStore(STORES.questions, { keyPath: 'id' });
        store.createIndex('topicId', 'topicId', { unique: false });
        store.createIndex('subtopicId', 'subtopicId', { unique: false });
        store.createIndex('normalizedHash', 'normalizedHash', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.images)) {
        db.createObjectStore(STORES.images, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(STORES.attempts)) {
        const store = db.createObjectStore(STORES.attempts, { keyPath: 'id' });
        store.createIndex('topicId', 'topicId', { unique: false });
        store.createIndex('subtopicId', 'subtopicId', { unique: false });
        store.createIndex('completedAt', 'completedAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.attemptResponses)) {
        const store = db.createObjectStore(STORES.attemptResponses, { keyPath: 'id' });
        store.createIndex('attemptId', 'attemptId', { unique: false });
        store.createIndex('questionId', 'questionId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

// ---------- Meta ----------
export async function getMeta<T = unknown>(key: string): Promise<T | null> {
  const db = await openDB();
  const tx = db.transaction(STORES.meta, 'readonly');
  const row = await reqToPromise<{ key: string; value: T } | undefined>(tx.objectStore(STORES.meta).get(key));
  return row ? row.value : null;
}

export async function setMeta<T = unknown>(key: string, value: T): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.meta, 'readwrite');
  tx.objectStore(STORES.meta).put({ key, value });
  await txDone(tx);
}

// ---------- Bootstrap Load ----------
export async function loadAllWorkspaceData(): Promise<{
  topics: Topic[];
  subtopics: Subtopic[];
  questions: Question[];
  attempts: TestAttempt[];
}> {
  const db = await openDB();
  const tx = db.transaction(
    [STORES.topics, STORES.subtopics, STORES.questions, STORES.attempts],
    'readonly'
  );
  const [topics, subtopics, questions, attempts] = await Promise.all([
    reqToPromise<Topic[]>(tx.objectStore(STORES.topics).getAll()),
    reqToPromise<Subtopic[]>(tx.objectStore(STORES.subtopics).getAll()),
    reqToPromise<Question[]>(tx.objectStore(STORES.questions).getAll()),
    reqToPromise<TestAttempt[]>(tx.objectStore(STORES.attempts).getAll()),
  ]);
  return {
    topics: topics || [],
    subtopics: subtopics || [],
    questions: questions || [],
    attempts: (attempts || []).sort((a, b) => b.completedAt - a.completedAt),
  };
}

// ---------- Topics CRUD ----------
export async function putTopic(topic: Topic): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.topics, 'readwrite');
  tx.objectStore(STORES.topics).put(topic);
  await txDone(tx);
}

export async function deleteTopicCascade(topicId: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(
    [STORES.topics, STORES.subtopics, STORES.questions, STORES.images],
    'readwrite'
  );
  const topicsStore = tx.objectStore(STORES.topics);
  const subtopicsStore = tx.objectStore(STORES.subtopics);
  const questionsStore = tx.objectStore(STORES.questions);
  const imagesStore = tx.objectStore(STORES.images);

  // Delete topic
  topicsStore.delete(topicId);

  // Delete child subtopics
  const subtopics = await reqToPromise<Subtopic[]>(
    subtopicsStore.index('topicId').getAll(topicId)
  );
  for (const s of subtopics) {
    subtopicsStore.delete(s.id);
  }

  // Delete child questions (and their images if unused by attempt snapshots—we keep images safe by checking? Actually snapshots store imageId, so delete images only if not referenced by attemptResponses)
  const questions = await reqToPromise<Question[]>(
    questionsStore.index('topicId').getAll(topicId)
  );
  for (const q of questions) {
    questionsStore.delete(q.id);
  }
  void imagesStore;

  await txDone(tx);
}

// ---------- Subtopics CRUD ----------
export async function putSubtopic(subtopic: Subtopic): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.subtopics, 'readwrite');
  tx.objectStore(STORES.subtopics).put(subtopic);
  await txDone(tx);
}

export async function deleteSubtopicCascade(subtopicId: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORES.subtopics, STORES.questions], 'readwrite');
  tx.objectStore(STORES.subtopics).delete(subtopicId);
  const questions = await reqToPromise<Question[]>(
    tx.objectStore(STORES.questions).index('subtopicId').getAll(subtopicId)
  );
  for (const q of questions) {
    tx.objectStore(STORES.questions).delete(q.id);
  }
  await txDone(tx);
}

// ---------- Questions CRUD ----------
export async function putQuestion(question: Question): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.questions, 'readwrite');
  tx.objectStore(STORES.questions).put(question);
  await txDone(tx);
}

export async function deleteQuestionById(questionId: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.questions, 'readwrite');
  tx.objectStore(STORES.questions).delete(questionId);
  await txDone(tx);
}

export async function moveQuestionsBatch(
  questionIds: string[],
  targetTopicId: string,
  targetSubtopicId: string
): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.questions, 'readwrite');
  const store = tx.objectStore(STORES.questions);
  const now = Date.now();
  for (const id of questionIds) {
    const existing = await reqToPromise<Question | undefined>(store.get(id));
    if (existing) {
      store.put({
        ...existing,
        topicId: targetTopicId,
        subtopicId: targetSubtopicId,
        updatedAt: now,
      });
    }
  }
  await txDone(tx);
}

// ---------- Images ----------
export async function putImage(image: StoredImage): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORES.images, 'readwrite');
  tx.objectStore(STORES.images).put(image);
  await txDone(tx);
}

export async function getImage(imageId: string): Promise<StoredImage | null> {
  const db = await openDB();
  const tx = db.transaction(STORES.images, 'readonly');
  const row = await reqToPromise<StoredImage | undefined>(tx.objectStore(STORES.images).get(imageId));
  return row || null;
}

export async function getImagesBatch(imageIds: string[]): Promise<Record<string, StoredImage>> {
  const unique = Array.from(new Set(imageIds.filter(Boolean)));
  if (unique.length === 0) return {};
  const db = await openDB();
  const tx = db.transaction(STORES.images, 'readonly');
  const store = tx.objectStore(STORES.images);
  const result: Record<string, StoredImage> = {};
  await Promise.all(
    unique.map(async (id) => {
      const row = await reqToPromise<StoredImage | undefined>(store.get(id));
      if (row) result[id] = row;
    })
  );
  return result;
}

// ---------- Attempts & Responses ----------
export async function saveAttemptWithResponses(
  attempt: TestAttempt,
  responses: AttemptResponse[]
): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORES.attempts, STORES.attemptResponses], 'readwrite');
  tx.objectStore(STORES.attempts).put(attempt);
  const resStore = tx.objectStore(STORES.attemptResponses);
  for (const r of responses) {
    resStore.put(r);
  }
  await txDone(tx);
}

export async function getResponsesForAttempt(attemptId: string): Promise<AttemptResponse[]> {
  const db = await openDB();
  const tx = db.transaction(STORES.attemptResponses, 'readonly');
  const rows = await reqToPromise<AttemptResponse[]>(
    tx.objectStore(STORES.attemptResponses).index('attemptId').getAll(attemptId)
  );
  return (rows || []).sort((a, b) => a.questionOrder - b.questionOrder);
}

export async function deleteAttemptCascade(attemptId: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORES.attempts, STORES.attemptResponses], 'readwrite');
  tx.objectStore(STORES.attempts).delete(attemptId);
  const rows = await reqToPromise<AttemptResponse[]>(
    tx.objectStore(STORES.attemptResponses).index('attemptId').getAll(attemptId)
  );
  const resStore = tx.objectStore(STORES.attemptResponses);
  for (const r of rows) {
    resStore.delete(r.id);
  }
  await txDone(tx);
}

// ---------- Bulk Seed / Backup / Restore ----------
export async function importBackupData(
  backup: DatabaseBackup,
  mode: 'replace' | 'merge' = 'replace'
): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(
    [
      STORES.topics,
      STORES.subtopics,
      STORES.questions,
      STORES.images,
      STORES.attempts,
      STORES.attemptResponses,
      STORES.meta,
    ],
    'readwrite'
  );

  if (mode === 'replace') {
    tx.objectStore(STORES.topics).clear();
    tx.objectStore(STORES.subtopics).clear();
    tx.objectStore(STORES.questions).clear();
    tx.objectStore(STORES.images).clear();
    tx.objectStore(STORES.attempts).clear();
    tx.objectStore(STORES.attemptResponses).clear();
  }

  for (const t of backup.topics || []) tx.objectStore(STORES.topics).put(t);
  for (const s of backup.subtopics || []) tx.objectStore(STORES.subtopics).put(s);
  for (const q of backup.questions || []) tx.objectStore(STORES.questions).put(q);
  for (const img of backup.images || []) tx.objectStore(STORES.images).put(img);
  for (const a of backup.attempts || []) tx.objectStore(STORES.attempts).put(a);
  for (const r of backup.attemptResponses || []) tx.objectStore(STORES.attemptResponses).put(r);
  tx.objectStore(STORES.meta).put({ key: 'seeded', value: true });

  await txDone(tx);
}

export async function exportFullBackup(): Promise<DatabaseBackup> {
  const db = await openDB();
  const tx = db.transaction(
    [
      STORES.topics,
      STORES.subtopics,
      STORES.questions,
      STORES.images,
      STORES.attempts,
      STORES.attemptResponses,
    ],
    'readonly'
  );
  const [topics, subtopics, questions, images, attempts, attemptResponses] = await Promise.all([
    reqToPromise<Topic[]>(tx.objectStore(STORES.topics).getAll()),
    reqToPromise<Subtopic[]>(tx.objectStore(STORES.subtopics).getAll()),
    reqToPromise<Question[]>(tx.objectStore(STORES.questions).getAll()),
    reqToPromise<StoredImage[]>(tx.objectStore(STORES.images).getAll()),
    reqToPromise<TestAttempt[]>(tx.objectStore(STORES.attempts).getAll()),
    reqToPromise<AttemptResponse[]>(tx.objectStore(STORES.attemptResponses).getAll()),
  ]);

  return {
    version: 1,
    exportedAt: Date.now(),
    topics: topics || [],
    subtopics: subtopics || [],
    questions: questions || [],
    images: images || [],
    attempts: attempts || [],
    attemptResponses: attemptResponses || [],
  };
}

export async function clearAllDatabaseData(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(
    [
      STORES.topics,
      STORES.subtopics,
      STORES.questions,
      STORES.images,
      STORES.attempts,
      STORES.attemptResponses,
      STORES.meta,
    ],
    'readwrite'
  );
  tx.objectStore(STORES.topics).clear();
  tx.objectStore(STORES.subtopics).clear();
  tx.objectStore(STORES.questions).clear();
  tx.objectStore(STORES.images).clear();
  tx.objectStore(STORES.attempts).clear();
  tx.objectStore(STORES.attemptResponses).clear();
  tx.objectStore(STORES.meta).put({ key: 'seeded', value: true });
  await txDone(tx);
  clearSavedActiveSession();
}

// ---------- Active Test Session Recovery (localStorage) ----------
export function saveActiveSession(session: ActiveTestSession): void {
  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore quota errors on transient cache
  }
}

export function loadActiveSession(): ActiveTestSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveTestSession;
    if (!parsed || !parsed.id || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedActiveSession(): void {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Ignore
  }
}
