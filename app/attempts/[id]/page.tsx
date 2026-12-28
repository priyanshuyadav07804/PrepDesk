import type { Metadata } from 'next';
import { AttemptResultRouteView } from '@/components/RouteViews';

export const metadata: Metadata = {
  title: 'Test Result — PrepDesk',
};

export default function AttemptResultPage() {
  return <AttemptResultRouteView />;
}
