'use client';

/**
 * "My Learning" panel for the /learn homepage — a client component that
 * summarises the visitor's local progress: courses in progress, lessons
 * completed, certificates earned, and a Continue CTA for the most recent
 * course. Renders an encouraging empty state for first-time visitors.
 */

import Link from 'next/link';
import { ArrowRight, Award, BookOpen, GraduationCap, Sparkles } from 'lucide-react';
import type { CourseIndexEntry } from '@/lib/learn/course-index';
import { useLearnProgress } from '@/hooks/use-learn-progress';
import { summarizeCourse } from '@/lib/learn/progress';

export function MyLearning({ courses }: { courses: CourseIndexEntry[] }) {
  const { state } = useLearnProgress();

  const summaries = courses.map((course) => ({
    course,
    summary: summarizeCourse(state?.[course.slug], course.lessonCount),
  }));
  const started = summaries.filter((s) => s.summary.status !== 'not-started');
  const graduated = summaries.filter((s) => s.summary.status === 'completed');
  const lessonsCompleted = started.reduce((sum, s) => sum + s.summary.completedLessons, 0);
  const recent = started.slice().sort((a, b) => {
    const ta = state?.[a.course.slug]?.lastActivityAt ?? '';
    const tb = state?.[b.course.slug]?.lastActivityAt ?? '';
    return tb.localeCompare(ta);
  })[0];

  return (
    <section
      aria-labelledby="my-learning-heading"
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
    >
      <div className="rounded-3xl border border-border/40 bg-gradient-to-br from-emerald-500/10 via-card/60 to-sky-500/5 p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2
              id="my-learning-heading"
              className="flex items-center gap-2 text-xl font-bold text-foreground sm:text-2xl"
            >
              <GraduationCap className="h-6 w-6 text-emerald-500" />
              My Learning
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
              Your progress is saved privately in your own browser — no account
              needed. Pick up exactly where you left off.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-3 sm:gap-6">
            <div className="text-center">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Started</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-foreground">{started.length}</dd>
            </div>
            <div className="text-center">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Lessons</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-foreground">{lessonsCompleted}</dd>
            </div>
            <div className="text-center">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Certificates</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-foreground">{graduated.length}</dd>
            </div>
          </dl>
        </div>

        {recent ? (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-border/40 bg-background/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {recent.summary.status === 'completed' ? 'Latest graduate' : 'Continue where you left off'}
                </p>
                <p className="truncate text-sm font-semibold text-foreground">{recent.course.title}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 w-40 max-w-[10rem] overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${recent.summary.percent}%` }}
                    />
                  </div>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {recent.summary.completedLessons}/{recent.course.lessonCount} lessons
                  </span>
                </div>
              </div>
            </div>
            <Link
              href={`/learn/${recent.course.slug}`}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
            >
              {recent.summary.status === 'completed' ? 'View certificate' : 'Continue'}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border/50 bg-background/40 p-6 text-center sm:flex-row sm:text-left">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
              <Sparkles className="h-5 w-5" />
            </div>
            <p className="flex-1 text-sm text-muted-foreground">
              You have not started a course yet. Every course below is free —
              begin with the LLM Course if you are new to Transformers, or jump
              straight into the Agents Course if you want to build today.
            </p>
            <Link
              href="/learn/llm-course"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
            >
              Start learning <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {graduated.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Award className="h-4 w-4 text-amber-500" />
            {graduated.map(({ course }) => (
              <Link
                key={course.slug}
                href={`/learn/${course.slug}`}
                className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
              >
                {course.title}
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
