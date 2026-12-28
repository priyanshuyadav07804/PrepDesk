import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { buildAttemptModel, mapAttemptResponses } from '@/lib/supabase/mappers';
import { notConfiguredResponse, uuidSchema } from '@/lib/supabase/validators';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid attempt ID.' }, { status: 400 });
  }

  const supabase = await getServerDbClient();
  const { data: attemptRow, error: attemptErr } = await supabase
    .from('test_attempts')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (attemptErr) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: attemptErr.message }, { status: 500 });
  }
  if (!attemptRow) {
    return NextResponse.json({ error: 'NOT_FOUND', message: 'Test attempt not found.' }, { status: 404 });
  }

  const [answersRes, topicRes, subtopicsRes] = await Promise.all([
    supabase
      .from('test_attempt_answers')
      .select('*')
      .eq('attempt_id', id)
      .order('question_order', { ascending: true }),
    supabase.from('topics').select('id, name').eq('id', attemptRow.topic_id).maybeSingle(),
    supabase.from('subtopics').select('id, name').eq('topic_id', attemptRow.topic_id),
  ]);

  if (answersRes.error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: answersRes.error.message }, { status: 500 });
  }

  const answers = answersRes.data ?? [];
  const qIds = Array.from(new Set(answers.map((a) => a.question_id)));
  const questionsRes =
    qIds.length > 0
      ? await supabase.from('questions').select('*').in('id', qIds)
      : { data: [], error: null };

  if (questionsRes.error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: questionsRes.error.message }, { status: 500 });
  }

  const questionMap = new Map((questionsRes.data ?? []).map((q) => [q.id, q]));
  const subtopicNameMap = new Map((subtopicsRes.data ?? []).map((s) => [s.id, s.name]));

  const attempt = buildAttemptModel(
    attemptRow,
    topicRes.data?.name || 'Topic',
    attemptRow.subtopic_id ? subtopicNameMap.get(attemptRow.subtopic_id) || null : null,
    answers,
    questionMap,
    subtopicNameMap
  );
  const responses = mapAttemptResponses(answers, questionMap, subtopicNameMap);

  return NextResponse.json({ attempt, responses });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid attempt ID.' }, { status: 400 });
  }

  const supabase = await getServerDbClient();
  const { error } = await supabase.from('test_attempts').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
