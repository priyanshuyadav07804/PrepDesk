import {
  OPTION_KEYS,
  type AttemptResponse,
  type OptionKey,
  type Question,
  type Subtopic,
  type TestAttempt,
  type Topic,
} from '@/lib/types';
import { computeQuestionHash, extractPlainText } from '@/lib/sanitize';
import type { Database } from './types';

type TopicRow = Database['public']['Tables']['topics']['Row'];
type SubtopicRow = Database['public']['Tables']['subtopics']['Row'];
type QuestionRow = Database['public']['Tables']['questions']['Row'];
type AttemptRow = Database['public']['Tables']['test_attempts']['Row'];
type AnswerRow = Database['public']['Tables']['test_attempt_answers']['Row'];

export function mapTopicRow(row: TopicRow): Topic {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

export function mapSubtopicRow(row: SubtopicRow): Subtopic {
  return {
    id: row.id,
    topicId: row.topic_id,
    name: row.name,
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

export function mapQuestionRow(row: QuestionRow): Question {
  const options: Record<OptionKey, string> = {
    A: row.option_a || '',
    B: row.option_b || '',
    C: row.option_c || '',
    D: row.option_d || '',
  };
  const plain = extractPlainText(row.question_text || '');
  const hasQuestionImage = Boolean(row.question_image_url);
  return {
    id: row.id,
    topicId: row.topic_id,
    subtopicId: row.subtopic_id || '',
    type: hasQuestionImage ? 'image' : 'text',
    questionText: row.question_text || '',
    questionPlainText: plain,
    questionImageId: null,
    questionImageUrl: row.question_image_url,
    options,
    optionImageUrls: {
      A: row.option_a_image_url,
      B: row.option_b_image_url,
      C: row.option_c_image_url,
      D: row.option_d_image_url,
    },
    correctAnswer: row.correct_answer,
    solutionText: row.solution_text || '',
    solutionImageId: null,
    solutionImageUrl: row.solution_image_url,
    normalizedHash: computeQuestionHash(plain, options),
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

export function normalizeOptionOrder(raw: unknown): OptionKey[] {
  if (Array.isArray(raw)) {
    const valid = raw.filter(
      (k): k is OptionKey => typeof k === 'string' && OPTION_KEYS.includes(k as OptionKey)
    );
    if (valid.length === 4) return valid;
  }
  return [...OPTION_KEYS];
}

export function buildAttemptModel(
  row: AttemptRow,
  topicName: string,
  subtopicName: string | null,
  answers: AnswerRow[],
  questionMap: Map<string, QuestionRow>,
  subtopicNameMap: Map<string, string>
): TestAttempt {
  const breakdown: TestAttempt['subtopicBreakdown'] = {};

  for (const ans of answers) {
    const q = questionMap.get(ans.question_id);
    const sId = q?.subtopic_id || 'general';
    const sName = subtopicNameMap.get(sId) || (q?.subtopic_id ? 'Subtopic' : 'General');
    if (!breakdown[sId]) {
      breakdown[sId] = {
        subtopicId: sId,
        subtopicName: sName,
        total: 0,
        attempted: 0,
        correct: 0,
        wrong: 0,
        unattempted: 0,
      };
    }
    breakdown[sId].total += 1;
    if (ans.selected_answer === null) {
      breakdown[sId].unattempted += 1;
    } else {
      breakdown[sId].attempted += 1;
      if (ans.is_correct) breakdown[sId].correct += 1;
      else breakdown[sId].wrong += 1;
    }
  }

  const attemptedCount = row.correct_answers + row.incorrect_answers;
  const totalQ = row.total_questions;
  const scorePct = totalQ > 0 ? Math.round((row.correct_answers / totalQ) * 10000) / 100 : 0;

  return {
    id: row.id,
    topicId: row.topic_id,
    topicName,
    subtopicId: row.subtopic_id,
    subtopicName,
    startedAt: Date.parse(row.started_at) || Date.now(),
    completedAt: Date.parse(row.completed_at) || Date.now(),
    durationAllocatedSeconds: row.duration_allocated_seconds,
    timeTakenSeconds: row.time_taken_seconds,
    totalQuestions: totalQ,
    attemptedCount,
    correctCount: row.correct_answers,
    wrongCount: row.incorrect_answers,
    unattemptedCount: row.unattempted,
    marksObtained: Number(row.total_marks) || 0,
    maxMarks: Number(row.max_marks) || totalQ,
    accuracyPercentage: Number(row.accuracy) || 0,
    scorePercentage: scorePct,
    shuffledQuestions: row.shuffled_questions,
    shuffledOptions: row.shuffled_options,
    timedOut: row.timed_out,
    subtopicBreakdown: breakdown,
  };
}

export function mapAttemptResponses(
  answers: AnswerRow[],
  questionMap: Map<string, QuestionRow>,
  subtopicNameMap: Map<string, string>
): AttemptResponse[] {
  return [...answers]
    .sort((a, b) => a.question_order - b.question_order)
    .map((ans) => {
      const q = questionMap.get(ans.question_id);
      const status =
        ans.selected_answer === null ? 'unattempted' : ans.is_correct ? 'correct' : 'wrong';
      const sId = q?.subtopic_id || '';
      return {
        id: ans.id,
        attemptId: ans.attempt_id,
        questionId: ans.question_id,
        questionOrder: ans.question_order,
        topicId: q?.topic_id || '',
        subtopicId: sId,
        subtopicName: subtopicNameMap.get(sId) || 'General',
        type: q?.question_image_url ? 'image' : 'text',
        questionText: q?.question_text || '<p><em>Question no longer exists.</em></p>',
        questionImageId: null,
        questionImageUrl: q?.question_image_url ?? null,
        options: {
          A: q?.option_a || '',
          B: q?.option_b || '',
          C: q?.option_c || '',
          D: q?.option_d || '',
        },
        optionImageUrls: {
          A: q?.option_a_image_url ?? null,
          B: q?.option_b_image_url ?? null,
          C: q?.option_c_image_url ?? null,
          D: q?.option_d_image_url ?? null,
        },
        optionOrder: normalizeOptionOrder(ans.option_order),
        selectedAnswer: ans.selected_answer,
        correctAnswer: ans.correct_answer,
        status,
        markedForReview: ans.is_marked_for_review,
        solutionText: q?.solution_text || '',
        solutionImageId: null,
        solutionImageUrl: q?.solution_image_url ?? null,
      };
    });
}
