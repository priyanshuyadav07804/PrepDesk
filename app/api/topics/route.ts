import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { mapTopicRow } from '@/lib/supabase/mappers';
import { notConfiguredResponse, topicCreateSchema } from '@/lib/supabase/validators';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const search = req.nextUrl.searchParams.get('search')?.trim() || '';
  const supabase = await getServerDbClient();

  let query = supabase.from('topics').select('*').order('name', { ascending: true });
  if (search) {
    query = query.ilike('name', `%${search.replace(/[%_]/g, '\\$&')}%`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }
  return NextResponse.json({ topics: (data ?? []).map(mapTopicRow) });
}

export async function POST(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const body = await req.json().catch(() => null);
  const parsed = topicCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid input.' },
      { status: 400 }
    );
  }

  const supabase = await getServerDbClient();
  const { data, error } = await supabase
    .from('topics')
    .insert({
      name: parsed.data.name,
      description: parsed.data.description ?? null,
    })
    .select('*')
    .single();

  if (error) {
    const isDuplicate = error.code === '23505';
    return NextResponse.json(
      {
        error: isDuplicate ? 'DUPLICATE_TOPIC' : 'DATABASE_ERROR',
        message: isDuplicate ? 'A topic with that name already exists.' : error.message,
      },
      { status: isDuplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ topic: mapTopicRow(data) }, { status: 201 });
}
