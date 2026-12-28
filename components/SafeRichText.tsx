'use client';

import React, { useMemo } from 'react';
import { sanitizeRichHtml } from '@/lib/sanitize';

interface SafeRichTextProps {
  html: string;
  className?: string;
}

export function SafeRichText({ html, className = '' }: SafeRichTextProps) {
  const cleanHtml = useMemo(() => sanitizeRichHtml(html), [html]);
  if (!cleanHtml) return null;

  return (
    <div
      className={`rich-content text-slate-800 dark:text-slate-200 leading-relaxed ${className}`}
      dangerouslySetInnerHTML={{ __html: cleanHtml }}
    />
  );
}
