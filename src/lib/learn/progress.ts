/**
 * LeadReach AI University — public learning-progress model.
 *
 * The Learn experience is intentionally open to the public: progress is kept
 * in the visitor's own browser (localStorage) — no account, no tracking, no
 * server-side storage. If Supabase auth is configured and the visitor is
 * logged in, the Learn trigger is hidden entirely; anonymous visitors keep
 * their university progress locally across visits.
 */

export interface QuizResult {
  passed: boolean;
  score: number;
  total: number;
  takenAt: string;
}

export interface CourseProgress {
  /** Lesson ids (course-units.ts `id`) marked as completed. */
  completed: string[];
  quiz?: QuizResult;
  firstVisitedAt: string;
  lastActivityAt: string;
}

/** course slug -> progress */
export type LearnProgressState = Record<string, CourseProgress>;

export const LEARN_PROGRESS_STORAGE_KEY = 'leadreach-learn-progress-v1';
export const LEARN_PROGRESS_EVENT = 'leadreach-learn-progress-changed';

export type CourseStatus = 'not-started' | 'in-progress' | 'ready-for-exam' | 'completed';

export interface CourseProgressSummary {
  status: CourseStatus;
  completedLessons: number;
  totalLessons: number;
  percent: number;
  quizPassed: boolean;
  quizScore: number | null;
  quizTotal: number | null;
}

export function summarizeCourse(
  progress: CourseProgress | undefined,
  totalLessons: number
): CourseProgressSummary {
  const completed = progress?.completed ?? [];
  // Defensive: lessons may be re-generated; count only existing ids.
  const completedLessons = Math.min(completed.length, totalLessons);
  const quizPassed = progress?.quiz?.passed ?? false;
  const percent = totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);
  const allLessonsDone = totalLessons > 0 && completedLessons >= totalLessons;

  let status: CourseStatus = 'not-started';
  if (allLessonsDone && quizPassed) status = 'completed';
  else if (allLessonsDone) status = 'ready-for-exam';
  else if (completedLessons > 0) status = 'in-progress';

  return {
    status,
    completedLessons,
    totalLessons,
    percent,
    quizPassed,
    quizScore: progress?.quiz?.score ?? null,
    quizTotal: progress?.quiz?.total ?? null,
  };
}

export function loadProgress(raw: string | null): LearnProgressState {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as LearnProgressState;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    // Basic shape validation per course entry.
    const clean: LearnProgressState = {};
    for (const [slug, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry !== 'object') continue;
      clean[slug] = {
        completed: Array.isArray(entry.completed) ? entry.completed.filter((id) => typeof id === 'string') : [],
        quiz:
          entry.quiz && typeof entry.quiz === 'object' && typeof entry.quiz.score === 'number'
            ? {
                passed: Boolean(entry.quiz.passed),
                score: entry.quiz.score,
                total: entry.quiz.total ?? entry.quiz.score,
                takenAt: typeof entry.quiz.takenAt === 'string' ? entry.quiz.takenAt : new Date().toISOString(),
              }
            : undefined,
        firstVisitedAt: typeof entry.firstVisitedAt === 'string' ? entry.firstVisitedAt : new Date().toISOString(),
        lastActivityAt: typeof entry.lastActivityAt === 'string' ? entry.lastActivityAt : new Date().toISOString(),
      };
    }
    return clean;
  } catch {
    return {};
  }
}

export function nextIncompleteLessonId(units: { lessons: { id: string }[] }[], completed: string[]): string | null {
  const done = new Set(completed);
  for (const unit of units) {
    for (const lesson of unit.lessons) {
      if (!done.has(lesson.id)) return lesson.id;
    }
  }
  return null;
}
