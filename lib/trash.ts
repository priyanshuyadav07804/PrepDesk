import type { TrashItem } from './types';

export const TRASH_STORAGE_KEY = 'prepdesk-trash-v1';
export const TRASH_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours (1 day)

export function loadTrashItems(): TrashItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TRASH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TrashItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        (item.kind === 'topic' || item.kind === 'subtopic') &&
        typeof item.name === 'string' &&
        typeof item.deletedAt === 'number' &&
        Number.isFinite(item.deletedAt)
    );
  } catch {
    return [];
  }
}

export function saveTrashItems(items: TrashItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function isTrashItemExpired(item: TrashItem, now = Date.now()): boolean {
  return now - item.deletedAt >= TRASH_RETENTION_MS;
}

export function getRemainingTrashMs(item: TrashItem, now = Date.now()): number {
  return Math.max(0, TRASH_RETENTION_MS - (now - item.deletedAt));
}

export function formatTrashTimeRemaining(item: TrashItem, now = Date.now()): string {
  const remainingMs = getRemainingTrashMs(item, now);
  if (remainingMs <= 0) return 'Expiring now';
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1) {
    return minutes > 0 ? `${hours}h ${minutes}m left` : `${hours}h left`;
  }
  return `${Math.max(1, minutes)}m left`;
}

export function formatTrashDeletedAt(deletedAt: number): string {
  try {
    return new Date(deletedAt).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
