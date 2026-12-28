'use client';

import React, { useEffect, useState } from 'react';
import { useWorkspace } from './WorkspaceContext';

const MIN_DISPLAY_MS = 320;
const FADE_OUT_MS = 380;

export function InitialLoader() {
  const { loading } = useWorkspace();
  const [minElapsed, setMinElapsed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Brief minimum display window so the loader never flashes abruptly on fast loads
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMinElapsed(true);
    }, MIN_DISPLAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // Begin smooth fade-out once both initial hydration and minimum display time complete
  useEffect(() => {
    if (dismissed || fadingOut) return;
    if (!loading && minElapsed) {
      const raf = window.requestAnimationFrame(() => {
        setFadingOut(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [loading, minElapsed, fadingOut, dismissed]);

  // Remove overlay completely from the DOM once fade-out completes
  useEffect(() => {
    if (!fadingOut || dismissed) return;
    const timer = window.setTimeout(() => {
      setDismissed(true);
    }, FADE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [fadingOut, dismissed]);

  if (dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading PrepDesk"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] transition-opacity duration-[360ms] ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center text-center px-6">
        {/* Soft pulsing ring emblem */}
        <div className="relative flex h-16 w-16 items-center justify-center mb-5">
          <span
            aria-hidden="true"
            className="animate-loader-ring absolute inset-0 rounded-full border-2 border-blue-500/35 dark:border-blue-400/35"
          />
          <span
            aria-hidden="true"
            className="absolute inset-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/70"
          />
          <span className="relative text-xl font-bold tracking-tight text-blue-600 dark:text-blue-400 select-none">
            P
          </span>
        </div>

        {/* Title */}
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          PrepDesk
        </h1>

        {/* Sleek indeterminate progress bar */}
        <div
          aria-hidden="true"
          className="mt-5 h-1 w-44 overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800"
        >
          <div className="animate-loader-bar h-full w-2/5 rounded-full bg-blue-600 dark:bg-blue-400" />
        </div>

        {/* Calm status line */}
        <p className="mt-3.5 text-sm font-medium text-slate-500 dark:text-slate-400">
          Preparing your workspace...
        </p>
      </div>
    </div>
  );
}
