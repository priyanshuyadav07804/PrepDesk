import { NextRequest, NextResponse } from 'next/server';
import { QUIZ_IMAGES_BUCKET, isSupabaseServerConfigured } from '@/lib/supabase/config';
import { extractStoragePathFromUrl, getServerDbClient } from '@/lib/supabase/server';
import { mapTopicRow } from '@/lib/supabase/mappers';
import {
  notConfiguredResponse,
  topicUpdateSchema,
  uuidSchema,
} from '@/lib/supabase/validators';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid topic ID.' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = topicUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid input.' },
      { status: 400 }
    );
  }

  const updates: { name?: string; description?: string | null } = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;

  const supabase = await getServerDbClient();
  const { data, error } = await supabase
    .from('topics')
    .update(updates)
    .eq('id', id)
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

  return NextResponse.json({ topic: mapTopicRow(data) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid topic ID.' }, { status: 400 });
  }

  const supabase = await getServerDbClient();

  // Gather image URLs for questions under this topic before cascading delete
  const { data: topicQuestions } = await supabase
    .from('questions')
    .select(
      'question_image_url, option_a_image_url, option_b_image_url, option_c_image_url, option_d_image_url, solution_image_url'
    )
    .eq('topic_id', id);

  // PostgreSQL ON DELETE CASCADE removes associated subtopics, questions, test_attempts, and test_attempt_answers
  const { error } = await supabase.from('topics').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }

  // Best-effort cleanup of orphaned Supabase Storage files
  if (topicQuestions && topicQuestions.length > 0) {
    const paths: string[] = [];
    for (const q of topicQuestions) {
      const urls = [
        q.question_image_url,
        q.option_a_image_url,
        q.option_b_image_url,
        q.option_c_image_url,
        q.option_d_image_url,
        q.solution_image_url,
      ];
      for (const u of urls) {
        const storagePath = extractStoragePathFromUrl(u);
        if (storagePath) paths.push(storagePath);
      }
    }
    if (paths.length > 0) {
      await supabase.storage.from(QUIZ_IMAGES_BUCKET).remove(paths).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true });
}
