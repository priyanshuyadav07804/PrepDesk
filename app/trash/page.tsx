import type { Metadata } from 'next';
import { TrashRouteView } from '@/components/RouteViews';

export const metadata: Metadata = {
  title: 'Trash — PrepDesk',
};

export default function TrashPage() {
  return <TrashRouteView />;
}
