'use client';

/**
 * Graduation quiz — the knowledge check that verifies learning actually
 * happened. Five multiple-choice questions per course (authored by LeadReach
 * on top of the public Hugging Face curricula). Passing (default 4/5)
 * together with a complete syllabus unlocks the certificate of completion.
 */

import { useMemo, useState } from 'react';
import { Award, CheckCircle2, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import type { CourseQuiz } from '@/lib/learn/course-meta';
import { useLearnProgress } from '@/hooks/use-learn-progress';

export function CourseQuiz({
  slug,
  quiz,
  totalLessons,
}: {
  slug: string;
  quiz: CourseQuiz;
  totalLessons: number;
}) {
  const { state, recordQuizResult } = useLearnProgress();
  const savedQuiz = state?.[slug]?.quiz;
  const savedPassed = savedQuiz?.passed ?? false;
  const savedScore = savedQuiz?.score ?? null;
  const allLessonsDone = (state?.[slug]?.completed.length ?? 0) >= totalLessons && totalLessons > 0;

  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const question = quiz.questions[current];
  const answered = Object.keys(answers).length;
  const score = useMemo(
    () => quiz.questions.reduce((n, q, i) => (answers[i] === q.correctIndex ? n + 1 : n), 0),
    [answers, quiz.questions]
  );
  const passed = score >= quiz.passScore;

  const select = (index: number) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [current]: index }));
  };

  const next = () => {
    if (current < quiz.questions.length - 1) setCurrent(current + 1);
    else submit();
  };

  const submit = () => {
    const finalScore = quiz.questions.reduce(
      (n, q, i) => (answers[i] === q.correctIndex ? n + 1 : n),
      0
    );
    setSubmitted(true);
    recordQuizResult(slug, finalScore, quiz.questions.length, quiz.passScore);
  };

  const retake = () => {
    setStarted(false);
    setCurrent(0);
    setAnswers({});
    setSubmitted(false);
  };

  /* ── Idle state ── */
  if (!started) {
    return (
      <section aria-labelledby="quiz-heading" className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-border/40 bg-gradient-to-br from-sky-500/10 via-card/60 to-emerald-500/10 p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-500">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 id="quiz-heading" className="text-lg font-bold text-foreground">
                  Graduation Quiz
                </h2>
                <p className="mt-1 max-w-lg text-sm leading-relaxed text-muted-foreground">
                  Five questions on the core concepts of the course.{' '}
                  {quiz.passScore}/5 correct unlocks your certificate —{' '}
                  {allLessonsDone
                    ? 'you have finished the syllabus, so passing this quiz graduates you.'
                    : 'finish the syllabus first, then pass the quiz to graduate.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStarted(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
            >
              {savedPassed ? 'Retake quiz' : answered > 0 ? 'Resume quiz' : 'Start quiz'}
            </button>
          </div>
          {savedScore !== null && (
            <p className="mt-4 border-t border-border/20 pt-4 text-xs text-muted-foreground">
              Last attempt: <span className="font-semibold text-foreground">{savedScore}/{quiz.questions.length}</span>{' '}
              {savedPassed ? '— passed' : '— not passed'}
            </p>
          )}
        </div>
      </section>
    );
  }

  /* ── Result state ── */
  if (submitted) {
    return (
      <section aria-labelledby="quiz-result-heading" className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div
          className={`rounded-3xl border p-6 sm:p-8 ${
            passed
              ? 'border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-card/60 to-emerald-500/5'
              : 'border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-card/60 to-amber-500/5'
          }`}
        >
          <div className="flex flex-col items-center text-center">
            {passed ? (
              <>
                <Award className="h-10 w-10 text-emerald-500" />
                <h2 id="quiz-result-heading" className="mt-4 text-2xl font-bold text-foreground">
                  {allLessonsDone ? 'Graduated!' : 'Quiz passed!'}
                </h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  You scored {score}/{quiz.questions.length}.{' '}
                  {allLessonsDone
                    ? 'Your certificate of completion is unlocked below.'
                    : 'Complete the remaining syllabus lessons to unlock your certificate.'}
                </p>
              </>
            ) : (
              <>
                <XCircle className="h-10 w-10 text-amber-500" />
                <h2 id="quiz-result-heading" className="mt-4 text-2xl font-bold text-foreground">
                  Almost there — {score}/{quiz.questions.length}
                </h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  You need {quiz.passScore}/{quiz.questions.length} to pass. Review the
                  explanations below, revisit the lessons, and try again — there is no limit
                  on attempts.
                </p>
              </>
            )}
          </div>

          <ol className="mt-8 space-y-4">
            {quiz.questions.map((q, i) => {
              const chosen = answers[i];
              const correct = chosen === q.correctIndex;
              return (
                <li key={q.prompt} className="rounded-2xl border border-border/40 bg-background/50 p-4">
                  <p className="flex items-start gap-2 text-sm font-medium text-foreground">
                    {correct ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    )}
                    {q.prompt}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">Answer:</span> {q.options[q.correctIndex]}
                    {!correct && (
                      <>
                        <br />
                        <span className="font-medium text-foreground">You chose:</span> {q.options[chosen ?? 0]}
                      </>
                    )}
                    <br />
                    {q.explanation}
                  </p>
                </li>
              );
            })}
          </ol>

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={retake}
              className="inline-flex items-center gap-2 rounded-xl border border-border/50 bg-card/60 px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-emerald-500/40 hover:text-emerald-500"
            >
              <RotateCcw className="h-4 w-4" /> Retake quiz
            </button>
          </div>
        </div>
      </section>
    );
  }

  /* ── Active quiz state ── */
  return (
    <section aria-labelledby="quiz-heading" className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-border/40 bg-card/70 p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <h2 id="quiz-heading" className="text-lg font-bold text-foreground">
            Graduation Quiz
          </h2>
          <div className="flex items-center gap-1.5" aria-label={`Question ${current + 1} of ${quiz.questions.length}`}>
            {quiz.questions.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 w-6 rounded-full transition-colors ${
                  i < current || (i === current && answers[i] !== undefined)
                    ? 'bg-emerald-500'
                    : i === current
                      ? 'bg-emerald-500/50'
                      : 'bg-secondary'
                }`}
              />
            ))}
          </div>
        </div>

        <p className="mt-2 text-xs text-muted-foreground">
          Question {current + 1} of {quiz.questions.length} · {answered} answered
        </p>

        <fieldset className="mt-6">
          <legend className="text-base font-semibold leading-relaxed text-foreground">
            {question.prompt}
          </legend>
          <div className="mt-4 space-y-2.5">
            {question.options.map((option, index) => {
              const selected = answers[current] === index;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => select(index)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                    selected
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-foreground'
                      : 'border-border/40 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                      selected ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-muted-foreground/40'
                    }`}
                  >
                    {String.fromCharCode(65 + index)}
                  </span>
                  {option}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-6 flex items-center justify-between">
          <button
            type="button"
            onClick={retake}
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            Start over
          </button>
          <div className="flex gap-2">
            {current > 0 && (
              <button
                type="button"
                onClick={() => setCurrent(current - 1)}
                className="rounded-xl border border-border/50 bg-card/60 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-border"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={next}
              disabled={answers[current] === undefined}
              className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {current === quiz.questions.length - 1 ? 'Submit' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
