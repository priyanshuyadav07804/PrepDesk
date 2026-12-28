import { NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import {
  buildAttemptModel,
  mapQuestionRow,
  mapSubtopicRow,
  mapTopicRow,
} from '@/lib/supabase/mappers';
import { notConfiguredResponse } from '@/lib/supabase/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isSupabaseServerConfigured()) {
    return notConfiguredResponse();
  }

  try {
    const supabase = await getServerDbClient();

    const [topicsRes, subtopicsRes, questionsRes, attemptsRes, answersRes] =
      await Promise.all([
        supabase.from('topics').select('*').order('created_at', { ascending: false }),
        supabase.from('subtopics').select('*').order('name', { ascending: true }),
        supabase.from('questions').select('*').order('created_at', { ascending: false }),
        supabase.from('test_attempts').select('*').order('completed_at', { ascending: false }),
        supabase.from('test_attempt_answers').select('*'),
      ]);

    const firstError =
      topicsRes.error ||
      subtopicsRes.error ||
      questionsRes.error ||
      attemptsRes.error ||
      answersRes.error;

    if (firstError) {
      return NextResponse.json(
        { error: 'DATABASE_ERROR', message: firstError.message },
        { status: 500 }
      );
    }

    const topicsRows = topicsRes.data ?? [];
    const subtopicsRows = subtopicsRes.data ?? [];
    const questionsRows = questionsRes.data ?? [];
    const attemptsRows = attemptsRes.data ?? [];
    const answersRows = answersRes.data ?? [];

    const topicNameMap = new Map(topicsRows.map((t) => [t.id, t.name]));
    const subtopicNameMap = new Map(subtopicsRows.map((s) => [s.id, s.name]));
    const questionMap = new Map(questionsRows.map((q) => [q.id, q]));

    const answersByAttempt = new Map<string, typeof answersRows>();
    for (const ans of answersRows) {
      const list = answersByAttempt.get(ans.attempt_id) || [];
      list.push(ans);
      answersByAttempt.set(ans.attempt_id, list);
    }

    const attempts = attemptsRows.map((row) =>
      buildAttemptModel(
        row,
        topicNameMap.get(row.topic_id) || 'Topic',
        row.subtopic_id ? subtopicNameMap.get(row.subtopic_id) || null : null,
        answersByAttempt.get(row.id) || [],
        questionMap,
        subtopicNameMap
      )
    );

    return NextResponse.json({
      topics: topicsRows.map(mapTopicRow),
      subtopics: subtopicsRows.map(mapSubtopicRow),
      questions: questionsRows.map(mapQuestionRow),
      attempts,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: 'SERVER_ERROR',
        message: err instanceof Error ? err.message : 'Unexpected server error.',
      },
      { status: 500 }
    );
  }
}
