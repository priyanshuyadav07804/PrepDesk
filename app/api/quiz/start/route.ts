import { NextRequest, NextResponse } from 'next/server';
import { OPTION_KEYS, type ActiveTestSession, type OptionKey } from '@/lib/types';
import { generateId, shuffleArray } from '@/lib/sanitize';
import {
  calculateTestDurationSeconds,
  normalizeNegativeMarks,
} from '@/lib/quiz-defaults';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { notConfiguredResponse, quizStartSchema } from '@/lib/supabase/validators';

export async function POST(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const body = await req.json().catch(() => null);
  const parsed = quizStartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid test configuration.' },
      { status: 400 }
    );
  }

  const cfg = parsed.data;
  const supabase = await getServerDbClient();

  const [topicRes, subtopicsRes] = await Promise.all([
    supabase.from('topics').select('id, name').eq('id', cfg.topicId).maybeSingle(),
    supabase.from('subtopics').select('id, name').eq('topic_id', cfg.topicId),
  ]);

  if (topicRes.error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: topicRes.error.message }, { status: 500 });
  }
  if (!topicRes.data) {
    return NextResponse.json({ error: 'NOT_FOUND', message: 'Selected topic was not found.' }, { status: 404 });
  }

  const subNameMap = new Map((subtopicsRes.data ?? []).map((s) => [s.id, s.name]));

  // Deliberately select ONLY public exam columns (no correct_answer, solution_text, or solution_image_url)
  let query = supabase
    .from('questions')
    .select(
      'id, topic_id, subtopic_id, question_text, question_image_url, option_a, option_b, option_c, option_d, option_a_image_url, option_b_image_url, option_c_image_url, option_d_image_url'
    )
    .eq('topic_id', cfg.topicId);

  if (cfg.subtopicId) {
    query = query.eq('subtopic_id', cfg.subtopicId);
  }

  const { data: rows, error } = await query;
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }

  let pool = rows ?? [];
  if (pool.length === 0) {
    return NextResponse.json(
      { error: 'EMPTY_POOL', message: 'No questions available for the selected test configuration.' },
      { status: 400 }
    );
  }

  if (cfg.shuffleQuestions) {
    pool = shuffleArray(pool);
  }
  pool = pool.slice(0, cfg.questionCount);

  const sessionQuestions = pool.map((q) => {
    // Always preserve original option order (A, B, C, D)
    const orderKeys: OptionKey[] = [...OPTION_KEYS];
    const textMap: Record<OptionKey, string> = {
      A: q.option_a || '',
      B: q.option_b || '',
      C: q.option_c || '',
      D: q.option_d || '',
    };
    const imgMap: Record<OptionKey, string | null> = {
      A: q.option_a_image_url,
      B: q.option_b_image_url,
      C: q.option_c_image_url,
      D: q.option_d_image_url,
    };

    return {
      questionId: q.id,
      topicId: q.topic_id,
      subtopicId: q.subtopic_id || '',
      subtopicName: (q.subtopic_id && subNameMap.get(q.subtopic_id)) || 'General',
      type: q.question_image_url ? ('image' as const) : ('text' as const),
      questionText: q.question_text || '',
      questionImageId: null,
      questionImageUrl: q.question_image_url,
      optionOrder: orderKeys.map((origKey, idx) => ({
        displayKey: OPTION_KEYS[idx],
        originalKey: origKey,
        text: textMap[origKey],
        imageUrl: imgMap[origKey],
      })),
    };
  });

  const durationSeconds = calculateTestDurationSeconds(sessionQuestions.length);
  const negativeMarks = normalizeNegativeMarks(cfg.negativeMarks);
  const now = Date.now();
  const session: ActiveTestSession = {
    id: generateId('sess'),
    config: {
      topicId: cfg.topicId,
      topicName: topicRes.data.name,
      subtopicId: cfg.subtopicId ?? null,
      subtopicName: cfg.subtopicId ? subNameMap.get(cfg.subtopicId) || null : null,
      questionCount: sessionQuestions.length,
      shuffleQuestions: cfg.shuffleQuestions,
      shuffleOptions: false,
      timerEnabled: cfg.timerEnabled,
      durationMinutes: durationSeconds / 60,
      durationSeconds,
      marksPerCorrect: cfg.marksPerCorrect,
      negativeMarks,
    },
    questions: sessionQuestions,
    answers: {},
    markedForReview: {},
    visited: { [sessionQuestions[0].questionId]: true },
    currentIndex: 0,
    startedAt: now,
    endsAt: cfg.timerEnabled ? now + durationSeconds * 1000 : null,
    elapsedSeconds: 0,
  };

  return NextResponse.json({ session });
}
