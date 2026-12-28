import { NextRequest, NextResponse } from 'next/server';
import { QUIZ_IMAGES_BUCKET, isSupabaseServerConfigured } from '@/lib/supabase/config';
import { extractStoragePathFromUrl, getServerDbClient } from '@/lib/supabase/server';
import { mapQuestionRow } from '@/lib/supabase/mappers';
import { sanitizeRichHtml } from '@/lib/sanitize';
import {
  notConfiguredResponse,
  questionUpsertSchema,
  uuidSchema,
} from '@/lib/supabase/validators';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid question ID.' }, { status: 400 });
  }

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
    .update({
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
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json({ question: mapQuestionRow(data) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid question ID.' }, { status: 400 });
  }

  const supabase = await getServerDbClient();
  const { data: existing } = await supabase
    .from('questions')
    .select(
      'question_image_url, option_a_image_url, option_b_image_url, option_c_image_url, option_d_image_url, solution_image_url'
    )
    .eq('id', id)
    .maybeSingle();

  const { error } = await supabase.from('questions').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }

  // Best-effort cleanup of orphaned Supabase Storage files
  if (existing) {
    const urls = [
      existing.question_image_url,
      existing.option_a_image_url,
      existing.option_b_image_url,
      existing.option_c_image_url,
      existing.option_d_image_url,
      existing.solution_image_url,
    ];
    const paths = urls
      .map((u) => extractStoragePathFromUrl(u))
      .filter((p): p is string => Boolean(p));
    if (paths.length > 0) {
      await supabase.storage.from(QUIZ_IMAGES_BUCKET).remove(paths).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true });
}
