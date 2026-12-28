export const DEFAULT_NEGATIVE_MARKS = 1 / 3;
export const SECONDS_PER_QUESTION = 75; // 1 minute 15 seconds per question
export const DEFAULT_SHUFFLE_QUESTIONS = true;
export const DEFAULT_SHUFFLE_OPTIONS = false;

/**
 * Normalizes floating-point approximations of 1/3 (e.g., 0.33 or 0.3333333)
 * back to exact 1 / 3 so deductions like 3 wrong answers equal exactly 1.00.
 */
export function normalizeNegativeMarks(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (Math.abs(value - 1 / 3) < 0.005) return 1 / 3;
  return Math.round(value * 10000) / 10000;
}

export function calculateTestDurationSeconds(questionCount: number): number {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(questionCount) ? questionCount : 0));
  return safeCount * SECONDS_PER_QUESTION;
}

export function formatCalculatedDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) {
    return `${secs} ${secs === 1 ? 'second' : 'seconds'}`;
  }
  if (secs === 0) {
    return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }
  return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ${secs} ${secs === 1 ? 'second' : 'seconds'}`;
}

export function formatNegativeMarkLabel(negativeMarks: number): string {
  const normalized = normalizeNegativeMarks(negativeMarks);
  if (normalized <= 0) return '0';
  if (normalized === 1 / 3) return '−1/3';
  return `−${Math.round(normalized * 100) / 100}`;
}
