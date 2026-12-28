import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loader2 } from 'lucide-react';
import { TopicsRouteView } from '@/components/RouteViews';

export const metadata: Metadata = {
  title: 'All Topics — PrepDesk',
};

export default function TopicsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center py-24 text-slate-500 dark:text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
        </div>
      }
    >
      <TopicsRouteView />
    </Suspense>
  );
}
