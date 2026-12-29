'use client';

/**
 * Course syllabus — the heart of the classroom. Lists every unit and lesson
 * (from the public Hugging Face course structure), lets the learner mark
 * lessons complete, highlights the next lesson to study ("Continue"), and
 * links each lesson to its canonical page on huggingface.co plus its
 * open-source file on GitHub.
 */

import { useMemo, useState } from 'react';
import { BookOpen, Check, ExternalLink, FileCode2, HelpCircle, Radio } from 'lucide-react';
import type { LearnUnit } from '@/lib/learn/course-units';
import { useLearnProgress } from '@/hooks/use-learn-progress';

const KIND_META: Record<string, { label: string; icon: typeof BookOpen; className: string }> = {
  lesson: { label: 'Lesson', icon: BookOpen, className: 'text-emerald-500 bg-emerald-500/10' },
  quiz: { label: 'Course quiz', icon: HelpCircle, className: 'text-amber-500 bg-amber-500/10' },
  live: { label: 'Live session', icon: Radio, className: 'text-sky-500 bg-sky-500/10' },
};

export function CourseSyllabus({
  slug,
  title,
  units,
  passScore,
}: {
  slug: string;
  title: string;
  units: LearnUnit[];
  passScore: number;
}) {
  const { state, setLessonComplete } = useLearnProgress();
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set([0]));

  const completed = useMemo(
    () => new Set(state?.[slug]?.completed ?? []),
    [state, slug]
  );

  const totalLessons = useMemo(() => units.reduce((n, u) => n + u.lessons.length, 0), [units]);
  const doneCount = units.reduce(
    (n, u) => n + u.lessons.filter((l) => completed.has(l.id)).length,
    0
  );
  const percent = totalLessons === 0 ? 0 : Math.round((doneCount / totalLessons) * 100);
  const nextLessonId = units
    .flatMap((u) => u.lessons)
    .find((l) => !completed.has(l.id))?.id;

  const toggleUnit = (index: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleAll = (open: boolean) => {
    setExpanded(open ? new Set(units.map((_, i) => i)) : new Set());
  };

  return (
    <section aria-labelledby="syllabus-heading" className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h2 id="syllabus-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
          Syllabus
        </h2>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-muted-foreground">
            {doneCount}/{totalLessons} lessons · {percent}%
          </span>
          <button
            type="button"
            onClick={() => toggleAll(expanded.size < units.length)}
            className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
          >
            {expanded.size < units.length ? 'Expand all' : 'Collapse all'}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${title} progress`}>
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        {nextLessonId
          ? 'Tick each lesson once you have studied it — your next lesson is highlighted below.'
          : 'All lessons complete — take the graduation quiz below to earn your certificate.'}
        {' '}
        Pass mark: {passScore}/5.
      </p>

      <div className="mt-6 space-y-3">
        {units.map((unit, unitIndex) => {
          const unitDone = unit.lessons.filter((l) => completed.has(l.id)).length;
          const unitPercent = unit.lessons.length === 0 ? 0 : Math.round((unitDone / unit.lessons.length) * 100);
          const isOpen = expanded.has(unitIndex) || unit.lessons.some((l) => l.id === nextLessonId);

          return (
            <article
              key={`${unitIndex}-${unit.title}`}
              className="overflow-hidden rounded-2xl border border-border/40 bg-card/60"
            >
              <button
                type="button"
                onClick={() => toggleUnit(unitIndex)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-secondary/40"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                    unitPercent === 100
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-secondary text-foreground'
                  }`}
                >
                  {unitPercent === 100 ? <Check className="h-4 w-4" /> : unitIndex + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">
                    {unit.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {unitDone}/{unit.lessons.length} lessons
                  </span>
                </span>
                <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-secondary sm:block">
                  <span
                    className="block h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${unitPercent}%` }}
                  />
                </span>
                <svg
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {isOpen && (
                <ol className="divide-y divide-border/20 border-t border-border/20">
                  {unit.lessons.map((lesson) => {
                    const done = completed.has(lesson.id);
                    const isNext = lesson.id === nextLessonId;
                    const kind = KIND_META[lesson.kind] ?? KIND_META.lesson;
                    return (
                      <li
                        key={lesson.id}
                        className={`flex items-center gap-3 px-5 py-3 transition-colors ${
                          isNext ? 'bg-emerald-500/5' : ''
                        }`}
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={done ? `Mark "${lesson.title}" as not completed` : `Mark "${lesson.title}" as completed`}
                          onClick={() => setLessonComplete(slug, lesson.id, !done)}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-muted-foreground/40 hover:border-emerald-500/60'
                          }`}
                        >
                          {done && <Check className="h-3.5 w-3.5" />}
                        </button>

                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${kind.className}`} title={kind.label}>
                          <kind.icon className="h-3.5 w-3.5" />
                        </span>

                        <a
                          href={lesson.hfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group/lesson min-w-0 flex-1"
                        >
                          <span
                            className={`block truncate text-sm transition-colors group-hover/lesson:text-emerald-500 ${
                              done
                                ? 'text-muted-foreground line-through decoration-emerald-500/50'
                                : 'text-foreground'
                            }`}
                          >
                            {lesson.title}
                          </span>
                        </a>

                        {isNext && (
                          <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                            Next up
                          </span>
                        )}

                        <a
                          href={lesson.ghUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open source file for "${lesson.title}" on GitHub`}
                          className="shrink-0 text-muted-foreground/70 transition-colors hover:text-foreground"
                        >
                          <FileCode2 className="h-3.5 w-3.5" />
                        </a>
                        <a
                          href={lesson.hfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open "${lesson.title}" on Hugging Face`}
                          className="shrink-0 text-muted-foreground/70 transition-colors hover:text-emerald-500"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </li>
                    );
                  })}
                </ol>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
