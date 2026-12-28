import type { ResponseStatus } from './types';

export const APP_ROUTES = {
  home: '/',
  topics: '/topics',
  addQuestion: '/add-question',
  history: '/history',
  analytics: '/analytics',
  trash: '/trash',
  quiz: '/quiz',
} as const;

export function buildTopicsUrl(options?: {
  topicId?: string | null;
  subtopicId?: string | null;
}): string {
  const params = new URLSearchParams();
  if (options?.topicId) params.set('topicId', options.topicId);
  if (options?.subtopicId) params.set('subtopicId', options.subtopicId);
  const qs = params.toString();
  return qs ? `${APP_ROUTES.topics}?${qs}` : APP_ROUTES.topics;
}

export function buildAddQuestionUrl(options?: {
  topicId?: string | null;
  subtopicId?: string | null;
  editId?: string | null;
}): string {
  const params = new URLSearchParams();
  if (options?.editId) params.set('edit', options.editId);
  if (options?.topicId) params.set('topicId', options.topicId);
  if (options?.subtopicId) params.set('subtopicId', options.subtopicId);
  const qs = params.toString();
  return qs ? `${APP_ROUTES.addQuestion}?${qs}` : APP_ROUTES.addQuestion;
}

export function buildAttemptResultUrl(attemptId: string): string {
  return `/attempts/${encodeURIComponent(attemptId)}`;
}

export function buildAttemptSolutionsUrl(
  attemptId: string,
  options?: { filter?: 'all' | ResponseStatus; index?: number }
): string {
  const params = new URLSearchParams();
  if (options?.filter && options.filter !== 'all') {
    params.set('filter', options.filter);
  }
  if (typeof options?.index === 'number' && options.index > 0) {
    params.set('index', String(Math.floor(options.index)));
  }
  const qs = params.toString();
  const base = `/attempts/${encodeURIComponent(attemptId)}/solutions`;
  return qs ? `${base}?${qs}` : base;
}

export function parseSolutionFilter(raw: string | null | undefined): 'all' | ResponseStatus {
  if (raw === 'correct' || raw === 'wrong' || raw === 'unattempted') return raw;
  return 'all';
}

export function parseSolutionIndex(raw: string | null | undefined): number {
  const parsed = Number.parseInt(raw || '0', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function isNavItemActive(pathname: string, targetHref: string): boolean {
  if (targetHref === APP_ROUTES.home) {
    return pathname === APP_ROUTES.home;
  }
  if (targetHref === APP_ROUTES.history) {
    return pathname === APP_ROUTES.history || pathname.startsWith('/attempts/');
  }
  return pathname === targetHref || pathname.startsWith(`${targetHref}/`);
}
