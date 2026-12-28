import { NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      database: isSupabaseServerConfigured() ? 'configured' : 'unconfigured',
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
