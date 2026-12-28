'use client';

import React, { useEffect, useRef } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Code,
  RemoveFormatting,
  Subscript,
  Superscript,
} from 'lucide-react';
import { sanitizeRichHtml } from '@/lib/sanitize';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onPasteImage?: (file: File) => void;
  placeholder?: string;
  minHeight?: string;
  id?: string;
  ariaLabel?: string;
}

interface ToolbarButton {
  command: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  arg?: string;
}

const TOOLBAR_BUTTONS: ToolbarButton[] = [
  { command: 'bold', label: 'Bold', icon: Bold },
  { command: 'italic', label: 'Italic', icon: Italic },
  { command: 'underline', label: 'Underline', icon: Underline },
  { command: 'strikeThrough', label: 'Strikethrough', icon: Strikethrough },
  { command: 'insertUnorderedList', label: 'Bullet list', icon: List },
  { command: 'insertOrderedList', label: 'Numbered list', icon: ListOrdered },
  { command: 'subscript', label: 'Subscript', icon: Subscript },
  { command: 'superscript', label: 'Superscript', icon: Superscript },
  { command: 'formatBlock', label: 'Code block', icon: Code, arg: 'pre' },
  { command: 'removeFormat', label: 'Clear formatting', icon: RemoveFormatting },
];

export function RichTextEditor({
  value,
  onChange,
  onPasteImage,
  placeholder = 'Write here...',
  minHeight = '128px',
  id,
  ariaLabel,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string>(value);

  useEffect(() => {
    if (!editorRef.current) return;
    if (value !== lastEmittedRef.current) {
      editorRef.current.innerHTML = sanitizeRichHtml(value);
      lastEmittedRef.current = value;
    }
  }, [value]);

  // Initialize innerHTML on mount
  useEffect(() => {
    if (editorRef.current && value && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = sanitizeRichHtml(value);
      lastEmittedRef.current = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInput = () => {
    if (!editorRef.current) return;
    const raw = editorRef.current.innerHTML;
    const cleaned = raw === '<br>' ? '' : raw;
    lastEmittedRef.current = cleaned;
    onChange(cleaned);
  };

  const runCommand = (btn: ToolbarButton) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    if (btn.command === 'formatBlock' && btn.arg === 'pre') {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const selected = sel.toString();
        document.execCommand('insertHTML', false, `<code>${selected.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code>`);
      } else {
        document.execCommand('formatBlock', false, 'pre');
      }
    } else {
      document.execCommand(btn.command, false, btn.arg);
    }
    handleInput();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (items && onPasteImage) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            onPasteImage(file);
            return;
          }
        }
      }
    }

    // Paste clean HTML or plain text
    const html = e.clipboardData?.getData('text/html');
    if (html) {
      e.preventDefault();
      const safe = sanitizeRichHtml(html);
      document.execCommand('insertHTML', false, safe);
      handleInput();
    }
  };

  const isEmpty = !value || value.replace(/<[^>]*>/g, '').trim() === '';

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all overflow-hidden">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 px-2 py-1.5">
        {TOOLBAR_BUTTONS.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.label}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                runCommand(btn);
              }}
              title={btn.label}
              aria-label={btn.label}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          );
        })}
        {onPasteImage && (
          <span className="ml-auto hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500 pr-1.5 whitespace-nowrap">
            Paste screenshot directly with Ctrl+V
          </span>
        )}
      </div>

      <div className="relative">
        {isEmpty && (
          <div className="pointer-events-none absolute top-3 left-3.5 text-sm text-slate-400 dark:text-slate-500 select-none">
            {placeholder}
          </div>
        )}
        <div
          id={id}
          ref={editorRef}
          contentEditable
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel || placeholder}
          onInput={handleInput}
          onPaste={handlePaste}
          onBlur={handleInput}
          style={{ minHeight }}
          className="rich-content w-full px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none overflow-y-auto max-h-80"
        />
      </div>
    </div>
  );
}
