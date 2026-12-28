'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Sun,
  Moon,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  RefreshCw,
} from 'lucide-react';
import { APP_ROUTES, isNavItemActive } from '@/lib/routes';
import { useTheme } from './ThemeProvider';
import { useWorkspace } from './WorkspaceContext';
import { TestConfigModal } from './TestConfigModal';
import { InitialLoader } from './InitialLoader';

const NAV_ITEMS = [
  { href: APP_ROUTES.home, label: 'Home' },
  { href: APP_ROUTES.addQuestion, label: 'Add Questions' },
  { href: APP_ROUTES.topics, label: 'All Topics' },
  { href: APP_ROUTES.history, label: 'Test History' },
  { href: APP_ROUTES.analytics, label: 'Performance' },
  { href: APP_ROUTES.trash, label: 'Trash' },
] as const;

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { theme, toggleTheme } = useTheme();
  const {
    loading,
    supabaseNotConfigured,
    loadError,
    subtopics,
    questions,
    trashItems,
    toasts,
    testConfigOpen,
    configTopic,
    configSubtopicId,
    retryConnection,
    closeTestConfig,
    handleStartTest,
  } = useWorkspace();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isQuizRoute = pathname === APP_ROUTES.quiz || pathname.startsWith(`${APP_ROUTES.quiz}/`);
  const isAddQuestionRoute =
    pathname === APP_ROUTES.addQuestion || pathname.startsWith(`${APP_ROUTES.addQuestion}/`);

  const renderToasts = () => (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-lg ${
            t.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100'
              : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
          }`}
        >
          {t.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );

  // Dedicated full-screen layout on /quiz
  if (isQuizRoute) {
    return (
      <>
        <InitialLoader />
        {children}
        {renderToasts()}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link
            href={APP_ROUTES.home}
            onClick={() => setMobileMenuOpen(false)}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            PrepDesk
          </Link>

          <nav className="hidden md:flex items-center gap-6 lg:gap-7" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = isNavItemActive(pathname, item.href);
              const badgeCount = item.href === APP_ROUTES.trash ? trashItems.length : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-1 inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {badgeCount > 0 && (
                    <span className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-red-100 dark:bg-red-950/70 px-1.5 text-[10px] font-semibold tabular-nums text-red-700 dark:text-red-300">
                      {badgeCount}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-blue-600 dark:bg-blue-400 rounded-full" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1"
            aria-label="Mobile navigation"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = isNavItemActive(pathname, item.href);
              const badgeCount = item.href === APP_ROUTES.trash ? trashItems.length : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{item.label}</span>
                  {badgeCount > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-100 dark:bg-red-950/70 px-1.5 text-[11px] font-semibold tabular-nums text-red-700 dark:text-red-300">
                      {badgeCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <main
        className={
          isAddQuestionRoute
            ? 'flex-1 mx-auto w-full max-w-[1800px] px-3 sm:px-4 lg:px-5 py-5'
            : 'flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8'
        }
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-500 dark:text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
            <p className="mt-3 text-sm">Loading question library from Supabase...</p>
          </div>
        ) : supabaseNotConfigured ? (
          <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Connect Your Supabase Project
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Supabase integration is ready, but your environment variables are not configured yet.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2 text-xs font-mono text-slate-700 dark:text-slate-200 overflow-x-auto">
              <p>NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url</p>
              <p>NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key</p>
              <p>SUPABASE_SERVICE_ROLE_KEY=your_server_only_service_role_key</p>
            </div>

            <ol className="list-decimal list-inside space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                Open your Supabase project SQL Editor and run{' '}
                <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                  supabase/migrations/0001_quiz_schema.sql
                </code>{' '}
                to create all tables, indexes, RLS policies, and the{' '}
                <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                  quiz-images
                </code>{' '}
                storage bucket.
              </li>
              <li>
                Optionally run{' '}
                <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                  supabase/seed.sql
                </code>{' '}
                for starter sample data.
              </li>
              <li>
                Set the three environment variables above in your hosting environment (or{' '}
                <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                  .env.local
                </code>{' '}
                locally) and retry.
              </li>
            </ol>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => void retryConnection()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Connection
              </button>
            </div>
          </div>
        ) : loadError ? (
          <div className="mx-auto max-w-xl rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div>
                <h1 className="text-base font-semibold text-slate-900 dark:text-white">
                  Unable to Load Workspace
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void retryConnection()}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 dark:text-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
          </div>
        ) : (
          children
        )}
      </main>

      <TestConfigModal
        open={testConfigOpen}
        topic={configTopic}
        subtopics={subtopics}
        questions={questions}
        initialSubtopicId={configSubtopicId}
        onStart={(cfg) => void handleStartTest(cfg)}
        onClose={closeTestConfig}
      />

      {renderToasts()}
      <InitialLoader />
    </div>
  );
}
