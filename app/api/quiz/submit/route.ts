import { NextRequest, NextResponse } from 'next/server';
import { OPTION_KEYS, type OptionKey } from '@/lib/types';
import {
  calculateTestDurationSeconds,
  normalizeNegativeMarks,
} from '@/lib/quiz-defaults';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { buildAttemptModel, mapAttemptResponses } from '@/lib/supabase/mappers';
import { notConfiguredResponse, quizSubmitSchema } from '@/lib/supabase/validators';

export async function POST(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const body = await req.json().catch(() => null);
  const parsed = quizSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid submission payload.' },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  const uniqueQuestionIds = Array.from(new Set(payload.questionIds));
  const supabase = await getServerDbClient();

  // Authoritatively load questions, topic, and subtopics from Supabase for server-side grading
  const [questionsRes, topicRes, subtopicsRes] = await Promise.all([
    supabase.from('questions').select('*').in('id', uniqueQuestionIds),
    supabase.from('topics').select('id, name').eq('id', payload.config.topicId).maybeSingle(),
    supabase.from('subtopics').select('id, name').eq('topic_id', payload.config.topicId),
  ]);

  if (questionsRes.error || topicRes.error) {
    return NextResponse.json(
      { error: 'DATABASE_ERROR', message: questionsRes.error?.message || topicRes.error?.message },
      { status: 500 }
    );
  }

  const questionMap = new Map((questionsRes.data ?? []).map((q) => [q.id, q]));
  const subtopicNameMap = new Map((subtopicsRes.data ?? []).map((s) => [s.id, s.name]));

  const orderedQuestions = payload.questionIds
    .map((id) => questionMap.get(id))
    .filter((q): q is NonNullable<typeof q> => Boolean(q));

  if (orderedQuestions.length === 0) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Submitted questions could not be found in the database.' },
      { status: 400 }
    );
  }

  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;

  const answerRowsToInsert = orderedQuestions.map((q, idx) => {
    const rawSelected = payload.answers[q.id] ?? null;
    const selected: OptionKey | null =
      rawSelected && OPTION_KEYS.includes(rawSelected) ? rawSelected : null;
    const isCorrect = selected !== null && selected === q.correct_answer;

    if (selected === null) {
      unattempted += 1;
    } else if (isCorrect) {
      correct += 1;
    } else {
      incorrect += 1;
    }

    const optOrder = payload.optionOrders[q.id];
    const validOrder: OptionKey[] =
      Array.isArray(optOrder) && optOrder.length === 4 ? optOrder : [...OPTION_KEYS];

    return {
      question_id: q.id,
      question_order: idx,
      option_order: validOrder,
      selected_answer: selected,
      correct_answer: q.correct_answer,
      is_correct: isCorrect,
      is_marked_for_review: Boolean(payload.markedForReview[q.id]),
    };
  });

  const totalQuestions = orderedQuestions.length;
  const attempted = correct + incorrect;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 10000) / 100 : 0;
  const effectiveNegative = normalizeNegativeMarks(payload.config.negativeMarks);
  const totalMarks =
    Math.round(
      (correct * payload.config.marksPerCorrect - incorrect * effectiveNegative) * 100
    ) / 100;
  const maxMarks = Math.round(totalQuestions * payload.config.marksPerCorrect * 100) / 100;
  const allocatedDurationSeconds = payload.config.timerEnabled
    ? calculateTestDurationSeconds(totalQuestions)
    : null;

  const completedAtDate = new Date();
  const parsedStartedAt = new Date(payload.startedAt);
  const startedAtIso = Number.isFinite(parsedStartedAt.getTime())
    ? parsedStartedAt.toISOString()
    : completedAtDate.toISOString();
  const completedAtIso = completedAtDate.toISOString();

  const { data: attemptRow, error: attemptErr } = await supabase
    .from('test_attempts')
    .insert({
      topic_id: payload.config.topicId,
      subtopic_id: payload.config.subtopicId ?? null,
      total_questions: totalQuestions,
      correct_answers: correct,
      incorrect_answers: incorrect,
      unattempted,
      accuracy,
      total_marks: totalMarks,
      max_marks: maxMarks,
      time_taken_seconds: Math.max(1, payload.elapsedSeconds),
      duration_allocated_seconds: allocatedDurationSeconds,
      shuffled_questions: payload.config.shuffleQuestions,
      shuffled_options: false,
      timed_out: payload.timedOut,
      started_at: startedAtIso,
      completed_at: completedAtIso,
    })
    .select('*')
    .single();

  if (attemptErr || !attemptRow) {
    return NextResponse.json(
      { error: 'DATABASE_ERROR', message: attemptErr?.message || 'Could not save test attempt.' },
      { status: 500 }
    );
  }

  const { data: insertedAnswers, error: ansErr } = await supabase
    .from('test_attempt_answers')
    .insert(
      answerRowsToInsert.map((row) => ({
        ...row,
        attempt_id: attemptRow.id,
      }))
    )
    .select('*');

  if (ansErr) {
    await supabase.from('test_attempts').delete().eq('id', attemptRow.id);
    return NextResponse.json(
      { error: 'DATABASE_ERROR', message: ansErr.message },
      { status: 500 }
    );
  }

  const answers = insertedAnswers ?? [];
  const topicName = topicRes.data?.name || payload.config.topicName || 'Topic';
  const subtopicName = payload.config.subtopicId
    ? subtopicNameMap.get(payload.config.subtopicId) || payload.config.subtopicName || null
    : null;

  const attempt = buildAttemptModel(
    attemptRow,
    topicName,
    subtopicName,
    answers,
    questionMap,
    subtopicNameMap
  );
  const responses = mapAttemptResponses(answers, questionMap, subtopicNameMap);

  return NextResponse.json({ attempt, responses }, { status: 201 });
}
