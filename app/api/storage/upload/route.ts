import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { QUIZ_IMAGES_BUCKET, isSupabaseServerConfigured } from '@/lib/supabase/config';
import { getServerDbClient } from '@/lib/supabase/server';
import { notConfiguredResponse } from '@/lib/supabase/validators';

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const ALLOWED_FOLDERS = new Set(['questions', 'options', 'solutions']);

export async function POST(req: NextRequest) {
  if (!isSupabaseServerConfigured()) return notConfiguredResponse();

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Expected multipart form data.' }, { status: 400 });
  }

  const file = formData.get('file');
  const folderRaw = String(formData.get('folder') || 'questions').trim().toLowerCase();
  const folder = ALLOWED_FOLDERS.has(folderRaw) ? folderRaw : 'questions';

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'No image file provided.' }, { status: 400 });
  }

  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Unsupported image type. Use PNG, JPEG, WebP, or GIF.' },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Image must be between 1 byte and 10 MB.' },
      { status: 400 }
    );
  }

  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const supabase = await getServerDbClient();
  const { error } = await supabase.storage
    .from(QUIZ_IMAGES_BUCKET)
    .upload(path, buffer, {
      contentType: file.type,
      cacheControl: '31536000',
      upsert: false,
    });

  if (error) {
    return NextResponse.json({ error: 'STORAGE_ERROR', message: error.message }, { status: 500 });
  }

  const { data: pub } = supabase.storage.from(QUIZ_IMAGES_BUCKET).getPublicUrl(path);

  return NextResponse.json(
    {
      url: pub.publicUrl,
      path,
      mimeType: file.type,
      sizeBytes: file.size,
    },
    { status: 201 }
  );
}
