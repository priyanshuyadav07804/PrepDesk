import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { mapQuestionRow } from '@/lib/supabase/mappers';
import { sanitizeRichHtml } from '@/lib/sanitize';
import {
  notConfiguredResponse,
  questionUpsertSchema,
  uuidSchema,
} from '@/lib/supabase/validators';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const topicId = req.nextUrl.searchParams.get('topicId');
  const subtopicId = req.nextUrl.searchParams.get('subtopicId');
  const type = req.nextUrl.searchParams.get('type');
  const search = req.nextUrl.searchParams.get('search')?.trim() || '';

  const supabase = await getServerDbClient();
  let query = supabase.from('questions').select('*').order('created_at', { ascending: false });

  if (topicId) {
    if (!uuidSchema.safeParse(topicId).success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid topic ID.' }, { status: 400 });
    }
    query = query.eq('topic_id', topicId);
  }
  if (subtopicId) {
    if (!uuidSchema.safeParse(subtopicId).success) {
      return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid subtopic ID.' }, { status: 400 });
    }
    query = query.eq('subtopic_id', subtopicId);
  }
  if (type === 'image') {
    query = query.not('question_image_url', 'is', null);
  } else if (type === 'text') {
    query = query.is('question_image_url', null);
  }
  if (search) {
    query = query.ilike('question_text', `%${search.replace(/[%_]/g, '\\$&')}%`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }
  return NextResponse.json({ questions: (data ?? []).map(mapQuestionRow) });
}

export async function POST(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const body = await req.json().catch(() => null);
  const parsed = questionUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid question data.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await getServerDbClient();

  const { data, error } = await supabase
    .from('questions')
    .insert({
      topic_id: d.topicId,
      subtopic_id: d.subtopicId ?? null,
      question_text: sanitizeRichHtml(d.questionText),
      question_image_url: d.questionImageUrl ?? null,
      option_a: d.optionA.trim(),
      option_b: d.optionB.trim(),
      option_c: d.optionC.trim(),
      option_d: d.optionD.trim(),
      option_a_image_url: d.optionAImageUrl ?? null,
      option_b_image_url: d.optionBImageUrl ?? null,
      option_c_image_url: d.optionCImageUrl ?? null,
      option_d_image_url: d.optionDImageUrl ?? null,
      correct_answer: d.correctAnswer,
      solution_text: d.solutionText ? sanitizeRichHtml(d.solutionText) : null,
      solution_image_url: d.solutionImageUrl ?? null,
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json({ question: mapQuestionRow(data) }, { status: 201 });
}
