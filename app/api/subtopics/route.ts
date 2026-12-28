import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { mapSubtopicRow } from '@/lib/supabase/mappers';
import {
  notConfiguredResponse,
  subtopicCreateSchema,
  uuidSchema,
} from '@/lib/supabase/validators';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const topicId = req.nextUrl.searchParams.get('topicId');
  const search = req.nextUrl.searchParams.get('search')?.trim() || '';

  const supabase = await getServerDbClient();
  let query = supabase.from('subtopics').select('*').order('name', { ascending: true });
  if (topicId) {
    if (!uuidSchema.safeParse(topicId).success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid topic ID.' }, { status: 400 });
    }
    query = query.eq('topic_id', topicId);
  }
  if (search) {
    query = query.ilike('name', `%${search.replace(/[%_]/g, '\\$&')}%`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }
  return NextResponse.json({ subtopics: (data ?? []).map(mapSubtopicRow) });
}

export async function POST(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const body = await req.json().catch(() => null);
  const parsed = subtopicCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid input.' },
      { status: 400 }
    );
  }

  const supabase = await getServerDbClient();
  const { data, error } = await supabase
    .from('subtopics')
    .insert({
      topic_id: parsed.data.topicId,
      name: parsed.data.name,
    })
    .select('*')
    .single();

  if (error) {
    const isDuplicate = error.code === '23505';
    return NextResponse.json(
      {
        error: isDuplicate ? 'DUPLICATE_SUBTOPIC' : 'DATABASE_ERROR',
        message: isDuplicate ? 'A subtopic with that name already exists under this topic.' : error.message,
      },
      { status: isDuplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ subtopic: mapSubtopicRow(data) }, { status: 201 });
}
