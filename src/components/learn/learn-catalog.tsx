'use client';

/**
 * Course catalog for the /learn university homepage — a client component so
 * each card can live-render the visitor's local progress (status badge,
 * progress bar, Continue CTA) from the shared useLearnProgress hook.
 */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, CheckCircle2, Clock, ExternalLink, Layers } from 'lucide-react';
import type { CourseIndexEntry } from '@/lib/learn/course-index';
import { useLearnProgress } from '@/hooks/use-learn-progress';
import { summarizeCourse } from '@/lib/learn/progress';
import type { LearnLevel } from '@/lib/learn/course-meta';

const LEVEL_STYLES: Record<LearnLevel, string> = {
  Beginner: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  Intermediate: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
  Advanced: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
};

const STATUS_LABEL: Record<string, string> = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  'ready-for-exam': 'Ready for exam',
  completed: 'Graduated',
};

export function LearnCatalog({ courses }: { courses: CourseIndexEntry[] }) {
  const { state } = useLearnProgress();
  const [activeCategory, setActiveCategory] = useState<string>('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(courses.map((course) => course.category)))],
    [courses]
  );

  const visible = useMemo(
    () => (activeCategory === 'All' ? courses : courses.filter((c) => c.category === activeCategory)),
    [courses, activeCategory]
  );

  return (
    <section aria-labelledby="catalog-heading" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="catalog-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
            The Course Catalog
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {courses.length} open courses — pick a path, track every lesson, pass the graduation
            quiz, and earn your certificate. All material by Hugging Face.
          </p>
        </div>
      </div>

      {/* Category filter */}
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter courses by category">
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            role="tab"
            aria-selected={activeCategory === category}
            onClick={() => setActiveCategory(category)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeCategory === category
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'border-border/40 bg-card/50 text-muted-foreground hover:border-border hover:text-foreground'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((course) => {
          const summary = summarizeCourse(state?.[course.slug], course.lessonCount);
          const done = summary.status === 'completed';
          return (
            <article
              key={course.slug}
              className="group relative flex flex-col rounded-2xl border border-border/40 bg-card/60 p-5 transition-all hover:border-emerald-500/40 hover:bg-card/90 hover:shadow-lg hover:shadow-emerald-500/5"
            >
              <div className="flex items-start justify-between gap-3">
                <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${LEVEL_STYLES[course.level]}`}>
                  {course.level}
                </span>
                {done && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Graduated
                  </span>
                )}
              </div>

              <h3 className="mt-3 text-lg font-semibold leading-snug text-foreground">
                <Link href={`/learn/${course.slug}`} className="after:absolute after:inset-0">
                  {course.title}
                </Link>
              </h3>
              <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-emerald-600/80 dark:text-emerald-400/80">
                {course.category}
              </p>
              <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                {course.tagline}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" /> {course.unitCount} units
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" /> {course.lessonCount} lessons
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> {course.effort}
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-muted-foreground">
                    {STATUS_LABEL[summary.status]}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {summary.completedLessons}/{course.lessonCount} · {summary.percent}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={`h-full rounded-full transition-all ${done ? 'bg-emerald-500' : 'bg-emerald-500/80'}`}
                    style={{ width: `${summary.percent}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 transition-colors group-hover:text-emerald-500 dark:text-emerald-400">
                  {summary.completedLessons > 0 ? 'Continue learning' : 'Start learning'}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
                <a
                  href={course.hfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative z-10 inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-emerald-500"
                  aria-label={`${course.title} on Hugging Face (opens in a new tab)`}
                >
                  Hugging Face <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
