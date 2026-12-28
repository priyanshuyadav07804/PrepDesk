import { NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { buildAttemptModel } from '@/lib/supabase/mappers';
import { notConfiguredResponse } from '@/lib/supabase/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const supabase = await getServerDbClient();
  const [attemptsRes, answersRes, topicsRes, subtopicsRes, questionsRes] =
    await Promise.all([
      supabase.from('test_attempts').select('*').order('completed_at', { ascending: false }),
      supabase.from('test_attempt_answers').select('*'),
      supabase.from('topics').select('id, name'),
      supabase.from('subtopics').select('id, name'),
      supabase.from('questions').select('*'),
    ]);

  const err =
    attemptsRes.error || answersRes.error || topicsRes.error || subtopicsRes.error || questionsRes.error;
  if (err) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: err.message }, { status: 500 });
  }

  const topicNameMap = new Map((topicsRes.data ?? []).map((t) => [t.id, t.name]));
  const subtopicNameMap = new Map((subtopicsRes.data ?? []).map((s) => [s.id, s.name]));
  const questionMap = new Map((questionsRes.data ?? []).map((q) => [q.id, q]));

  const answersByAttempt = new Map<string, NonNullable<typeof answersRes.data>>();
  for (const ans of answersRes.data ?? []) {
    const list = answersByAttempt.get(ans.attempt_id) || [];
    list.push(ans);
    answersByAttempt.set(ans.attempt_id, list);
  }

  const attempts = (attemptsRes.data ?? []).map((row) =>
    buildAttemptModel(
      row,
      topicNameMap.get(row.topic_id) || 'Topic',
      row.subtopic_id ? subtopicNameMap.get(row.subtopic_id) || null : null,
      answersByAttempt.get(row.id) || [],
      questionMap,
      subtopicNameMap
    )
  );

  return NextResponse.json({ attempts });
}
