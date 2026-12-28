import type { Metadata } from 'next';
import { AnalyticsRouteView } from '@/components/RouteViews';

export const metadata: Metadata = {
  title: 'Performance — PrepDesk',
};

export default function AnalyticsPage() {
  return <AnalyticsRouteView />;
}
