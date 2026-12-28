import type {
  ActiveTestSession,
  AttemptResponse,
  OptionKey,
  Question,
  Subtopic,
  TestAttempt,
  TestConfig,
  Topic,
} from './types';

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  let payload: Record<string, unknown> = {};
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }
  if (!res.ok) {
    const code = typeof payload.error === 'string' ? payload.error : 'API_ERROR';
    const message =
      typeof payload.message === 'string'
        ? payload.message
        : `Request failed with status ${res.status}`;
    throw new ApiError(message, code, res.status);
  }
  return payload as T;
}

export async function fetchWorkspace(): Promise<{
  topics: Topic[];
  subtopics: Subtopic[];
  questions: Question[];
  attempts: TestAttempt[];
}> {
  const res = await fetch('/api/workspace', { cache: 'no-store' });
  return parseJsonOrThrow(res);
}

export async function apiCreateTopic(name: string, description?: string): Promise<Topic> {
  const res = await fetch('/api/topics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description: description || null }),
  });
  const data = await parseJsonOrThrow<{ topic: Topic }>(res);
  return data.topic;
}

export async function apiUpdateTopic(
  id: string,
  updates: { name?: string; description?: string | null }
): Promise<Topic> {
  const res = await fetch(`/api/topics/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await parseJsonOrThrow<{ topic: Topic }>(res);
  return data.topic;
}

export async function apiDeleteTopic(id: string): Promise<void> {
  const res = await fetch(`/api/topics/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await parseJsonOrThrow(res);
}

export async function apiCreateSubtopic(topicId: string, name: string): Promise<Subtopic> {
  const res = await fetch('/api/subtopics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topicId, name }),
  });
  const data = await parseJsonOrThrow<{ subtopic: Subtopic }>(res);
  return data.subtopic;
}

export async function apiUpdateSubtopic(id: string, name: string): Promise<Subtopic> {
  const res = await fetch(`/api/subtopics/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const data = await parseJsonOrThrow<{ subtopic: Subtopic }>(res);
  return data.subtopic;
}

export async function apiDeleteSubtopic(id: string): Promise<void> {
  const res = await fetch(`/api/subtopics/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await parseJsonOrThrow(res);
}

export interface SaveQuestionInput {
  topicId: string;
  subtopicId: string | null;
  questionText: string;
  questionImageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  optionAImageUrl: string | null;
  optionBImageUrl: string | null;
  optionCImageUrl: string | null;
  optionDImageUrl: string | null;
  correctAnswer: OptionKey;
  solutionText: string | null;
  solutionImageUrl: string | null;
}

export async function apiCreateQuestion(input: SaveQuestionInput): Promise<Question> {
  const res = await fetch('/api/questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonOrThrow<{ question: Question }>(res);
  return data.question;
}

export async function apiUpdateQuestion(id: string, input: SaveQuestionInput): Promise<Question> {
  const res = await fetch(`/api/questions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonOrThrow<{ question: Question }>(res);
  return data.question;
}

export async function apiDeleteQuestion(id: string): Promise<void> {
  const res = await fetch(`/api/questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await parseJsonOrThrow(res);
}

export async function apiMoveQuestions(
  questionIds: string[],
  targetTopicId: string,
  targetSubtopicId: string | null
): Promise<void> {
  const res = await fetch('/api/questions/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionIds, targetTopicId, targetSubtopicId }),
  });
  await parseJsonOrThrow(res);
}

export async function apiStartQuiz(config: TestConfig): Promise<ActiveTestSession> {
  const res = await fetch('/api/quiz/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topicId: config.topicId,
      subtopicId: config.subtopicId,
      questionCount: config.questionCount,
      shuffleQuestions: config.shuffleQuestions,
      shuffleOptions: false,
      timerEnabled: config.timerEnabled,
      durationMinutes: config.durationMinutes,
      durationSeconds: config.durationSeconds,
      marksPerCorrect: config.marksPerCorrect,
      negativeMarks: config.negativeMarks,
    }),
  });
  const data = await parseJsonOrThrow<{ session: ActiveTestSession }>(res);
  return data.session;
}

export async function apiSubmitQuiz(payload: {
  config: TestConfig;
  questionIds: string[];
  optionOrders: Record<string, OptionKey[]>;
  answers: Record<string, OptionKey | null>;
  markedForReview: Record<string, boolean>;
  startedAt: number;
  elapsedSeconds: number;
  timedOut: boolean;
}): Promise<{ attempt: TestAttempt; responses: AttemptResponse[] }> {
  const res = await fetch('/api/quiz/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function apiGetAttemptDetails(
  id: string
): Promise<{ attempt: TestAttempt; responses: AttemptResponse[] }> {
  const res = await fetch(`/api/attempts/${encodeURIComponent(id)}`, { cache: 'no-store' });
  return parseJsonOrThrow(res);
}

export async function apiDeleteAttempt(id: string): Promise<void> {
  const res = await fetch(`/api/attempts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await parseJsonOrThrow(res);
}

export async function apiUploadQuizImage(
  file: File,
  folder: 'questions' | 'options' | 'solutions'
): Promise<{ url: string; path: string; mimeType: string; sizeBytes: number }> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);
  const res = await fetch('/api/storage/upload', {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow(res);
}

export async function apiDeleteQuizImage(url: string): Promise<void> {
  const res = await fetch('/api/storage/delete', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  await parseJsonOrThrow(res);
}
