'use client';

/**
 * Certificate of completion — unlocked when the learner has completed 100%
 * of the syllabus AND passed the graduation quiz. Rendered as a premium
 * digital diploma that can be printed or saved as PDF straight from the
 * browser, with clear attribution of the course material to Hugging Face.
 */

import { Award, CheckCircle2, GraduationCap, Printer } from 'lucide-react';
import { summarizeCourse } from '@/lib/learn/progress';
import { useLearnProgress } from '@/hooks/use-learn-progress';

export function CourseCertificate({
  slug,
  title,
  totalLessons,
}: {
  slug: string;
  title: string;
  totalLessons: number;
}) {
  const { state } = useLearnProgress();
  const summary = summarizeCourse(state?.[slug], totalLessons);
  const completedAt = state?.[slug]?.quiz?.takenAt
    ? new Date(state[slug].quiz!.takenAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  if (summary.status !== 'completed') {
    const remaining = totalLessons - summary.completedLessons;
    return (
      <section aria-labelledby="certificate-heading" className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-dashed border-border/50 bg-card/40 p-6 text-center sm:p-8">
          <Award className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <h2 id="certificate-heading" className="mt-3 text-lg font-bold text-foreground">
            Certificate of Completion
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            {remaining > 0
              ? `${remaining} more lesson${remaining === 1 ? '' : 's'} and a passed graduation quiz unlock your certificate for ${title}.`
              : `Pass the graduation quiz${summary.quizPassed ? '' : ''} to unlock your certificate for ${title}.`}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="certificate-heading" className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
      <div className="print:hidden">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="certificate-heading" className="flex items-center gap-2 text-xl font-bold text-foreground sm:text-2xl">
              <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              You graduated!
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Congratulations — you completed all {totalLessons} lessons and passed the
              graduation quiz.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
          >
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </button>
        </div>
      </div>

      {/* The certificate itself */}
      <div className="mt-6 print:mt-0">
        <div className="relative overflow-hidden rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-500/[0.07] via-card to-amber-500/[0.05] p-8 text-center sm:p-12">
          <div className="pointer-events-none absolute inset-3 rounded-2xl border border-emerald-500/20" />
          <GraduationCap className="mx-auto h-10 w-10 text-emerald-500" />
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
            LeadReach AI University
          </p>
          <p className="mt-6 text-xs uppercase tracking-widest text-muted-foreground">
            Certificate of Completion
          </p>
          <h3 className="mx-auto mt-4 max-w-xl text-2xl font-bold leading-snug text-foreground sm:text-3xl">
            {title}
          </h3>
          <p className="mt-3 text-sm text-muted-foreground">
            has been successfully completed with a passing graduation-quiz score
            of {summary.quizScore}/{summary.quizTotal}
          </p>
          <div className="mx-auto mt-8 flex max-w-md items-center justify-center gap-6 text-center text-xs text-muted-foreground">
            <div className="flex-1">
              <div className="mx-auto h-px w-16 bg-border" />
              <p className="mt-2 font-medium text-foreground">Completed</p>
              <p className="mt-0.5">{completedAt}</p>
            </div>
            <div className="flex-1">
              <div className="mx-auto h-px w-16 bg-border" />
              <p className="mt-2 font-medium text-foreground">Lessons</p>
              <p className="mt-0.5 tabular-nums">
                {summary.completedLessons}/{summary.totalLessons}
              </p>
            </div>
          </div>
          <p className="mx-auto mt-8 max-w-md text-[11px] leading-relaxed text-muted-foreground">
            Course material created and owned by{' '}
            <a
              href="https://huggingface.co/learn"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-600 dark:text-emerald-400"
            >
              Hugging Face
            </a>{' '}
            and its community authors, published free at
            huggingface.co/learn. This certificate records self-reported study
            progress stored in the recipient&apos;s browser.
          </p>
        </div>
      </div>
    </section>
  );
}
