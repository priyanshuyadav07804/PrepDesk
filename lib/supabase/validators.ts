import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseUrl } from './config';

export const uuidSchema = z.string().uuid('Invalid identifier format.');

export const optionKeySchema = z.enum(['A', 'B', 'C', 'D']);

function isSafeImageUrl(val: string | null | undefined): boolean {
  if (!val) return true;
  if (val.length > 2048) return false;
  try {
    const u = new URL(val);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const base = getSupabaseUrl();
    if (base) {
      const baseOrigin = new URL(base).origin;
      return u.origin === baseOrigin;
    }
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export const optionalImageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .nullable()
  .optional()
  .refine((v) => isSafeImageUrl(v), 'Image URL must point to a valid Supabase Storage object.');

export const topicCreateSchema = z.object({
  name: z.string().trim().min(1, 'Topic name is required.').max(120),
  description: z.string().trim().max(500).nullable().optional(),
});

export const topicUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Topic name is required.').max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

export const subtopicCreateSchema = z.object({
  topicId: uuidSchema,
  name: z.string().trim().min(1, 'Subtopic name is required.').max(120),
});

export const subtopicUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Subtopic name is required.').max(120),
});

export const questionUpsertSchema = z
  .object({
    topicId: uuidSchema,
    subtopicId: uuidSchema.nullable().optional(),
    questionText: z.string().max(25000).default(''),
    questionImageUrl: optionalImageUrlSchema,
    optionA: z.string().max(4000).default(''),
    optionB: z.string().max(4000).default(''),
    optionC: z.string().max(4000).default(''),
    optionD: z.string().max(4000).default(''),
    optionAImageUrl: optionalImageUrlSchema,
    optionBImageUrl: optionalImageUrlSchema,
    optionCImageUrl: optionalImageUrlSchema,
    optionDImageUrl: optionalImageUrlSchema,
    correctAnswer: optionKeySchema,
    solutionText: z.string().max(30000).nullable().optional(),
    solutionImageUrl: optionalImageUrlSchema,
  })
  .refine(
    (d) => d.questionText.replace(/<[^>]+>/g, '').trim().length > 0 || Boolean(d.questionImageUrl),
    { message: 'Provide either question text or a question image.' }
  )
  .refine(
    (d) =>
      (d.optionA.trim().length > 0 || Boolean(d.optionAImageUrl)) &&
      (d.optionB.trim().length > 0 || Boolean(d.optionBImageUrl)) &&
      (d.optionC.trim().length > 0 || Boolean(d.optionCImageUrl)) &&
      (d.optionD.trim().length > 0 || Boolean(d.optionDImageUrl)),
    { message: 'All four options (A, B, C, D) must have text or an image.' }
  );

export const moveQuestionsSchema = z.object({
  questionIds: z.array(uuidSchema).min(1).max(500),
  targetTopicId: uuidSchema,
  targetSubtopicId: uuidSchema.nullable().optional(),
});

export const quizStartSchema = z.object({
  topicId: uuidSchema,
  subtopicId: uuidSchema.nullable().optional(),
  questionCount: z.number().int().min(1).max(200),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(false),
  timerEnabled: z.boolean().default(true),
  durationMinutes: z.number().min(0.1).max(600).optional(),
  durationSeconds: z.number().int().min(1).max(36000).optional(),
  marksPerCorrect: z.number().min(0.25).max(100).default(1),
  negativeMarks: z.number().min(0).max(50).default(1 / 3),
});

export const quizSubmitSchema = z.object({
  config: z.object({
    topicId: uuidSchema,
    topicName: z.string().max(160).optional(),
    subtopicId: uuidSchema.nullable().optional(),
    subtopicName: z.string().max(160).nullable().optional(),
    questionCount: z.number().int().min(1).max(200),
    shuffleQuestions: z.boolean().default(true),
    shuffleOptions: z.boolean().default(false),
    timerEnabled: z.boolean().default(true),
    durationMinutes: z.number().min(0.1).max(600).optional(),
    durationSeconds: z.number().int().min(1).max(36000).optional(),
    marksPerCorrect: z.number().min(0.25).max(100).default(1),
    negativeMarks: z.number().min(0).max(50).default(1 / 3),
  }),
  questionIds: z.array(uuidSchema).min(1).max(200),
  optionOrders: z.record(z.string(), z.array(optionKeySchema).length(4)).default({}),
  answers: z.record(z.string(), optionKeySchema.nullable()).default({}),
  markedForReview: z.record(z.string(), z.boolean()).default({}),
  startedAt: z.number().finite().positive(),
  elapsedSeconds: z.number().int().min(0).max(86400),
  timedOut: z.boolean().default(false),
});

export function notConfiguredResponse() {
  return NextResponse.json(
    {
      error: 'SUPABASE_NOT_CONFIGURED',
      message:
        'Supabase environment variables are not configured yet. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.',
    },
    { status: 503 }
  );
}
