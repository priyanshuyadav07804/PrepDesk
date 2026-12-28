'use client';

import React, { useEffect, useState } from 'react';
import { ZoomIn, X } from 'lucide-react';
import { getImage } from '@/lib/db';

interface StoredImageViewProps {
  imageUrl?: string | null;
  imageId?: string | null;
  alt: string;
  className?: string;
  maxHeightClass?: string;
  allowZoom?: boolean;
}

export function StoredImageView({
  imageUrl,
  imageId,
  alt,
  className = '',
  maxHeightClass = 'max-h-72',
  allowZoom = true,
}: StoredImageViewProps) {
  const [loaded, setLoaded] = useState<{ id: string; dataUrl: string | null } | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (imageUrl || !imageId) return;
    let active = true;
    getImage(imageId)
      .then((img) => {
        if (active) setLoaded({ id: imageId, dataUrl: img?.dataUrl || null });
      })
      .catch(() => {
        if (active) setLoaded({ id: imageId, dataUrl: null });
      });
    return () => {
      active = false;
    };
  }, [imageUrl, imageId]);

  const loading = !imageUrl && Boolean(imageId) && loaded?.id !== imageId;
  const resolvedSrc =
    imageUrl || (imageId && loaded?.id === imageId ? loaded.dataUrl : null);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  if (!imageUrl && !imageId) return null;

  if (loading) {
    return (
      <div className="h-36 w-full max-w-md animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
    );
  }

  if (!resolvedSrc) return null;

  return (
    <>
      <div
        className={`group relative inline-block overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          className={`block w-auto max-w-full ${maxHeightClass} object-contain ${
            allowZoom ? 'cursor-zoom-in' : ''
          }`}
          onClick={allowZoom ? () => setZoomed(true) : undefined}
        />
        {allowZoom && (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="Zoom image"
            className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-xs font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            Zoom
          </button>
        )}
      </div>

      {zoomed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={() => setZoomed(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="absolute top-4 right-4 rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
            aria-label="Close zoomed image"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolvedSrc}
            alt={alt}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
