'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, RotateCcw, Clock, Folder, Layers, AlertCircle, Loader2 } from 'lucide-react';
import type { TrashItem } from '@/lib/types';
import { formatTrashDeletedAt, formatTrashTimeRemaining } from '@/lib/trash';
import { ConfirmDialog } from './ConfirmDialog';

interface TrashViewProps {
  items: TrashItem[];
  onRunCleanup: () => Promise<number>;
  onRestore: (item: TrashItem) => void;
  onPermanentDelete: (item: TrashItem) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function TrashView({
  items,
  onRunCleanup,
  onRestore,
  onPermanentDelete,
  onNotify,
}: TrashViewProps) {
  const [pendingDelete, setPendingDelete] = useState<TrashItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  // Automatically check and remove expired (>24h) items whenever opening Trash
  useEffect(() => {
    void onRunCleanup();
  }, [onRunCleanup]);

  // Refresh countdown labels every minute
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => b.deletedAt - a.deletedAt),
    [items]
  );

  const trashedTopicIds = useMemo(
    () => new Set(items.filter((i) => i.kind === 'topic').map((i) => i.id)),
    [items]
  );

  const handleConfirmPermanentDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setBusyId(target.id);
    try {
      await onPermanentDelete(target);
      setPendingDelete(null);
      onNotify(
        `Permanently deleted ${target.kind === 'topic' ? 'topic' : 'subtopic'} "${target.name}".`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : `Failed to permanently delete "${target.name}".`,
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Trash
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Deleted topics and subtopics stay here for 24 hours before being permanently removed automatically.
          </p>
        </div>

        {sortedItems.length > 0 && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
            <Trash2 className="h-3.5 w-3.5 text-slate-400" />
            {sortedItems.length} {sortedItems.length === 1 ? 'item' : 'items'} in Trash
          </div>
        )}
      </div>

      {sortedItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-16 text-center">
          <Trash2 className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
          <h2 className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-200">
            Trash is empty
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Items you delete will appear here for 24 hours so you can restore them if needed.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedItems.map((item) => {
            const isTopic = item.kind === 'topic';
            const parentInTrash =
              !isTopic && Boolean(item.topicId && trashedTopicIds.has(item.topicId));
            const isBusy = busyId === item.id;
            const remainingLabel = formatTrashTimeRemaining(item, now);

            return (
              <article
                key={`${item.kind}-${item.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex items-start gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                      isTopic
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
                        : 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400'
                    }`}
                  >
                    {isTopic ? <Folder className="h-5 w-5" /> : <Layers className="h-5 w-5" />}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white break-words">
                        {item.name}
                      </h2>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                          isTopic
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                        }`}
                      >
                        {isTopic ? 'Topic' : 'Subtopic'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {!isTopic && item.topicName && (
                        <>
                          <span>Under {item.topicName}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>
                        {item.questionCount} {item.questionCount === 1 ? 'question' : 'questions'}
                      </span>
                      {isTopic && (item.subtopicCount ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.subtopicCount}{' '}
                            {item.subtopicCount === 1 ? 'subtopic' : 'subtopics'}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Deleted {formatTrashDeletedAt(item.deletedAt)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        Auto-deletes: {remainingLabel}
                      </span>
                      {parentInTrash && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          Restoring will also restore parent topic &ldquo;{item.topicName}&rdquo;
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRestore(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setPendingDelete(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Delete Permanently
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete
            ? `Permanently delete "${pendingDelete.name}"?`
            : 'Permanently delete item?'
        }
        description={
          pendingDelete?.kind === 'topic'
            ? 'This will permanently delete this topic along with its subtopics, questions, and test attempts from the database. This cannot be undone.'
            : 'This will permanently delete this subtopic from the database. This cannot be undone.'
        }
        confirmLabel={busyId ? 'Deleting...' : 'Delete Permanently'}
        variant="danger"
        onConfirm={() => void handleConfirmPermanentDelete()}
        onCancel={() => {
          if (!busyId) setPendingDelete(null);
        }}
      />
    </div>
  );
}
