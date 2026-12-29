/**
 * From Uiverse.io by Nawsome - https://uiverse.io/Nawsome/wet-mayfly-23
 * MIT License, Copyright (c) Nawsome
 *
 * Adapted for LeadReach as the "Learn" trigger:
 * - generic Uiverse class names were renamed to the scoped .learn-hub-*
 *   family (see globals.css) to avoid collisions; the look, animation
 *   timing and behaviour are unchanged. The wheel is transparent and
 *   floats over the page.
 * - rendered from MarketingLayout, so it appears on the landing page and
 *   every other public marketing sub-page — but NOT for logged-in users
 *   (a Supabase session cookie hides it) and not inside /learn itself.
 * - clicking the wheel opens the free Hugging Face course library and
 *   the LeadReach AI University entrance (/learn).
 */

'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { BookOpen, CheckCircle2, ExternalLink, GraduationCap, Search, X } from 'lucide-react';
import { COURSE_INDEX } from '@/lib/learn/course-index';
import { useLearnProgress } from '@/hooks/use-learn-progress';
import { summarizeCourse } from '@/lib/learn/progress';

/** Supabase auth sessions are stored as sb-<ref>-auth-token cookies. */
function hasSupabaseSession(): boolean {
  if (typeof document === 'undefined') return false;
  return /(?:^|;\s*)sb-[a-z0-9-]+-auth-token=/.test(document.cookie);
}

/**
 * Session visibility as an external-store read over document.cookie.
 * Cookie changes (login/logout) always accompany a page load, but a cheap
 * 2s poll also catches same-tab changes without re-mounting.
 */
const getServerHidden = () => false;

function subscribeCookie(callback: () => void): () => void {
  const id = window.setInterval(callback, 2000);
  return () => window.clearInterval(id);
}

function useHiddenForLoggedInUser(): boolean {
  return useSyncExternalStore(subscribeCookie, hasSupabaseSession, getServerHidden);
}

/**
 * Landing-family "Learn" hub: transparent hamster-wheel trigger fixed to the
 * bottom-right corner. The panel opens above the wheel with the 13 free
 * Hugging Face courses, the visitor's local progress, and the entrance to the
 * full university experience at /learn.
 */
export function LearnHub() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const { state } = useLearnProgress();

  // Public marketing surfaces only: hide for logged-in users and inside /learn.
  const hidden = useHiddenForLoggedInUser();
  const inLearn = pathname?.startsWith('/learn') ?? false;

  // Escape closes the panel; clicks outside the hub close it too.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const courses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COURSE_INDEX;
    return COURSE_INDEX.filter(
      (course) =>
        course.title.toLowerCase().includes(q) ||
        course.tagline.toLowerCase().includes(q) ||
        course.category.toLowerCase().includes(q)
    );
  }, [query]);

  // NOTE: the panel destinations use plain anchors (not <Link>): the
  // landing page's Spline WebGL scene makes SPA transitions unreliable
  // (pre-existing, reproducible on main), and a full load into the
  // university always works. Once inside /learn, this hub hides itself.
  if (hidden || inLearn) return null;

  const completedCount = COURSE_INDEX.filter((course) => {
    const summary = summarizeCourse(state?.[course.slug], course.lessonCount);
    return summary.status === 'completed';
  }).length;

  return (
    <div
      ref={rootRef}
      className="fixed bottom-4 right-4 z-50 flex flex-col items-center gap-2 sm:bottom-6 sm:right-6"
    >
      {/* ── University panel (opens above the wheel) ── */}
      {open && (
        <div
          role="dialog"
          aria-label="Free AI courses library — LeadReach AI University"
          className="animate-in fade-in-0 zoom-in-95 absolute bottom-[calc(100%+0.5rem)] right-0 flex max-h-[72vh] w-[min(92vw,28rem)] flex-col overflow-hidden rounded-2xl border border-border/40 bg-card/95 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border/20 p-5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Learn <span className="text-muted-foreground font-normal">— free AI university</span>
                </h2>
                <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
                  Free, hands-on courses for everyone who wants to understand AI, not just use it —
                  by Hugging Face, open to everyone.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close courses library"
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* University entrance + progress */}
          <div className="border-b border-border/20 px-5 py-3">
            <a
              href="/learn"
              className="group flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 transition-colors hover:bg-emerald-500/20"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                <GraduationCap className="h-4 w-4" />
                Enter LeadReach AI University
              </span>
              <span className="text-xs text-muted-foreground">
                {completedCount > 0 ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {completedCount} completed
                  </span>
                ) : (
                  '13 courses'
                )}
              </span>
            </a>
          </div>

          {/* Search */}
          <div className="border-b border-border/20 px-5 py-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-border/40 bg-background/60 px-3 py-1.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search courses — agents, audio, robotics…"
                aria-label="Search courses"
                className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <nav aria-label="Hugging Face courses" className="flex-1 overflow-y-auto p-2">
            {courses.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                No courses match “{query}”.
              </p>
            )}
            {courses.map((course) => {
              const summary = summarizeCourse(state?.[course.slug], course.lessonCount);
              return (
                <a
                  key={course.slug}
                  href={`/learn/${course.slug}`}
                  className="group flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-secondary/70"
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500 transition-colors group-hover:bg-emerald-500/20">
                    {summary.status === 'completed' ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <BookOpen className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">{course.title}</span>
                      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                        {course.level}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {course.tagline}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${summary.percent}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                        {summary.completedLessons}/{course.lessonCount}
                      </span>
                    </div>
                  </div>
                </a>
              );
            })}
          </nav>

          <div className="border-t border-border/20 px-5 py-3">
            <p className="text-xs text-muted-foreground">
              All courses created and owned by{' '}
              <a
                href="https://huggingface.co/learn"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-emerald-500 hover:underline"
              >
                Hugging Face
                <ExternalLink className="h-3 w-3" />
              </a>{' '}
              — free and open to everyone.
            </p>
          </div>
        </div>
      )}

      {/* ── Trigger: transparent hamster wheel + Learn label ── */}
      {/* Rendered as an anchor to /learn with a preventDefault'd onClick:
          when React is hydrated, the click toggles this panel (SPA UX);
          if the landing page's heavy 3D shell delays or breaks hydration,
          the native anchor still carries visitors straight to the
          university — the button can never be a dead spot. */}
      <a
        href="/learn"
        onClick={(event) => {
          event.preventDefault();
          setOpen((value) => !value);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Learn — open the free AI university and course library"
        className="group flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {/* From Uiverse.io by Nawsome - https://uiverse.io/Nawsome/wet-mayfly-23
            (scoped .learn-hub-* classes; animation unchanged) */}
        <div
          aria-hidden="true"
          className="learn-hub-wheel-and-hamster transition-transform duration-300 group-hover:scale-105 group-active:scale-95"
        >
          <div className="learn-hub-wheel" />
          <div className="learn-hub-hamster">
            <div className="learn-hub-hamster__body">
              <div className="learn-hub-hamster__head">
                <div className="learn-hub-hamster__ear" />
                <div className="learn-hub-hamster__eye" />
                <div className="learn-hub-hamster__nose" />
              </div>
              <div className="learn-hub-hamster__limb learn-hub-hamster__limb--fr" />
              <div className="learn-hub-hamster__limb learn-hub-hamster__limb--fl" />
              <div className="learn-hub-hamster__limb learn-hub-hamster__limb--br" />
              <div className="learn-hub-hamster__limb learn-hub-hamster__limb--bl" />
              <div className="learn-hub-hamster__tail" />
            </div>
          </div>
          <div className="learn-hub-spoke" />
        </div>
        <span className="rounded-full border border-border/40 bg-card/80 px-3 py-1 text-xs font-semibold text-foreground shadow-sm backdrop-blur-sm transition-colors group-hover:border-emerald-500/40 group-hover:text-emerald-500">
          Learn
        </span>
      </a>
    </div>
  );
}
