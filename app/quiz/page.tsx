import type { Metadata } from 'next';
import { QuizRouteView } from '@/components/RouteViews';

export const metadata: Metadata = {
  title: 'Active Test — PrepDesk',
};

export default function QuizPage() {
  return <QuizRouteView />;
}
