import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { QUIZ_IMAGES_BUCKET, isSupabaseServerConfigured } from '@/lib/supabase/config';
import { extractStoragePathFromUrl, getServerDbClient } from '@/lib/supabase/server';
import { notConfiguredResponse } from '@/lib/supabase/validators';

const deleteSchema = z.object({
  url: z.string().trim().min(1).max(2048),
});

const SAFE_OBJECT_PATH = /^(questions|options|solutions)\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/i;

export async function DELETE(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const body = await req.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Valid image URL is required.' },
      { status: 400 }
    );
  }

  const path = extractStoragePathFromUrl(parsed.data.url);
  if (!path || !SAFE_OBJECT_PATH.test(path)) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Invalid quiz-images storage path.' },
      { status: 400 }
    );
  }

  const supabase = await getServerDbClient();
  const { error } = await supabase.storage.from(QUIZ_IMAGES_BUCKET).remove([path]);
  if (error) {
    return NextResponse.json({ error: 'STORAGE_ERROR', message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
