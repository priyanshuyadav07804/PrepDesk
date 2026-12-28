import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { mapSubtopicRow } from '@/lib/supabase/mappers';
import {
  notConfiguredResponse,
  subtopicUpdateSchema,
  uuidSchema,
} from '@/lib/supabase/validators';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid subtopic ID.' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = subtopicUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid input.' },
      { status: 400 }
    );
  }

  const supabase = await getServerDbClient();
  const { data, error } = await supabase
    .from('subtopics')
    .update({ name: parsed.data.name })
    .eq('id', id)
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

  return NextResponse.json({ subtopic: mapSubtopicRow(data) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid subtopic ID.' }, { status: 400 });
  }

  const supabase = await getServerDbClient();
  const { error } = await supabase.from('subtopics').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
