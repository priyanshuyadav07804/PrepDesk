import type { Metadata } from 'next';
import { HistoryRouteView } from '@/components/RouteViews';

export const metadata: Metadata = {
  title: 'Test History — PrepDesk',
};

export default function HistoryPage() {
  return <HistoryRouteView />;
}
