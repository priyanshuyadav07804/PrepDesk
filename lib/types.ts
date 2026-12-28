export type OptionKey = 'A' | 'B' | 'C' | 'D';

export const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export type QuestionType = 'text' | 'image';

export interface QuestionOption {
  key: OptionKey;
  text: string;
  imageUrl?: string | null;
}

export interface Topic {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Subtopic {
  id: string;
  topicId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export type TrashItemKind = 'topic' | 'subtopic';

export interface TrashItem {
  id: string;
  kind: TrashItemKind;
  name: string;
  topicId?: string;
  topicName?: string;
  questionCount: number;
  subtopicCount?: number;
  attemptCount?: number;
  deletedAt: number;
}

export interface StoredImage {
  id: string;
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
  name?: string;
  createdAt: number;
}

export interface Question {
  id: string;
  topicId: string;
  subtopicId: string;
  type: QuestionType;
  questionText: string;
  questionPlainText: string;
  questionImageId?: string | null;
  questionImageUrl?: string | null;
  options: Record<OptionKey, string>;
  optionImageUrls?: Partial<Record<OptionKey, string | null>>;
  correctAnswer: OptionKey;
  solutionText: string;
  solutionImageId?: string | null;
  solutionImageUrl?: string | null;
  normalizedHash: string;
  createdAt: number;
  updatedAt: number;
}

export interface TestConfig {
  topicId: string;
  topicName: string;
  subtopicId: string | null;
  subtopicName: string | null;
  questionCount: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  timerEnabled: boolean;
  durationMinutes: number;
  durationSeconds?: number;
  marksPerCorrect: number;
  negativeMarks: number;
}

// Active quiz question payload sent to browser (deliberately omits correctAnswer and solution fields)
export interface TestSessionQuestion {
  questionId: string;
  topicId: string;
  subtopicId: string;
  subtopicName: string;
  type: QuestionType;
  questionText: string;
  questionImageId?: string | null;
  questionImageUrl?: string | null;
  optionOrder: Array<{
    displayKey: OptionKey;
    originalKey: OptionKey;
    text: string;
    imageUrl?: string | null;
  }>;
}

export interface ActiveTestSession {
  id: string;
  config: TestConfig;
  questions: TestSessionQuestion[];
  answers: Record<string, OptionKey | null>;
  markedForReview: Record<string, boolean>;
  visited: Record<string, boolean>;
  currentIndex: number;
  startedAt: number;
  endsAt: number | null;
  elapsedSeconds: number;
}

export type ResponseStatus = 'correct' | 'wrong' | 'unattempted';

export interface AttemptResponse {
  id: string;
  attemptId: string;
  questionId: string;
  questionOrder: number;
  topicId: string;
  subtopicId: string;
  subtopicName: string;
  type: QuestionType;
  questionText: string;
  questionImageId?: string | null;
  questionImageUrl?: string | null;
  options: Record<OptionKey, string>;
  optionImageUrls?: Partial<Record<OptionKey, string | null>>;
  optionOrder: OptionKey[];
  selectedAnswer: OptionKey | null;
  correctAnswer: OptionKey;
  status: ResponseStatus;
  markedForReview: boolean;
  solutionText: string;
  solutionImageId?: string | null;
  solutionImageUrl?: string | null;
}

export interface TestAttempt {
  id: string;
  topicId: string;
  topicName: string;
  subtopicId: string | null;
  subtopicName: string | null;
  startedAt: number;
  completedAt: number;
  durationAllocatedSeconds: number | null;
  timeTakenSeconds: number;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  marksObtained: number;
  maxMarks: number;
  accuracyPercentage: number;
  scorePercentage: number;
  shuffledQuestions: boolean;
  shuffledOptions: boolean;
  timedOut: boolean;
  subtopicBreakdown: Record<
    string,
    {
      subtopicId: string;
      subtopicName: string;
      total: number;
      attempted: number;
      correct: number;
      wrong: number;
      unattempted: number;
    }
  >;
}

export type AppView =
  | 'home'
  | 'add-question'
  | 'topics'
  | 'history'
  | 'analytics'
  | 'trash'
  | 'quiz'
  | 'result'
  | 'solution';

export interface DatabaseBackup {
  version: number;
  exportedAt: number;
  topics: Topic[];
  subtopics: Subtopic[];
  questions: Question[];
  images: StoredImage[];
  attempts: TestAttempt[];
  attemptResponses: AttemptResponse[];
}

export type TopicSortOption =
  | 'name-asc'
  | 'name-desc'
  | 'most-questions'
  | 'least-questions'
  | 'recent';
