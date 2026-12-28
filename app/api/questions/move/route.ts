import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { moveQuestionsSchema, notConfiguredResponse } from '@/lib/supabase/validators';

export async function POST(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const body = await req.json().catch(() => null);
  const parsed = moveQuestionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid move request.' },
      { status: 400 }
    );
  }

  const supabase = await getServerDbClient();
  const { error } = await supabase
    .from('questions')
    .update({
      topic_id: parsed.data.targetTopicId,
      subtopic_id: parsed.data.targetSubtopicId ?? null,
    })
    .in('id', parsed.data.questionIds);

  if (error) {
    return NextResponse.json({ error: 'DATABASE_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
