'use client';

/**
 * useLearnProgress — client hook over the public localStorage progress model.
 *
 * Built on useSyncExternalStore (the canonical way to consume an external
 * store like localStorage): every mutation writes the store and dispatches a
 * custom window event (LEARN_PROGRESS_EVENT), which re-syncs all mounted
 * subscribers — the hub panel, catalog badges, syllabus and quiz stay in
 * perfect sync without prop drilling.
 */

import { useCallback, useSyncExternalStore } from 'react';
import {
  CourseProgress,
  LEARN_PROGRESS_EVENT,
  LEARN_PROGRESS_STORAGE_KEY,
  LearnProgressState,
  loadProgress,
} from '@/lib/learn/progress';

const EMPTY_STATE: LearnProgressState = {};

/**
 * Snapshot cache: the parsed state object must stay referentially stable
 * between reads or useSyncExternalStore will loop — we key the cache on the
 * raw localStorage string.
 */
let cachedRaw: string | null | undefined;
let cachedParsed: LearnProgressState = EMPTY_STATE;

function getSnapshot(): LearnProgressState {
  const raw =
    typeof window === 'undefined' ? null : window.localStorage.getItem(LEARN_PROGRESS_STORAGE_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedParsed = loadProgress(raw);
  }
  return cachedParsed;
}

function getServerSnapshot(): LearnProgressState {
  return EMPTY_STATE;
}

function subscribe(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === LEARN_PROGRESS_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(LEARN_PROGRESS_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(LEARN_PROGRESS_EVENT, callback);
  };
}

function readState(): LearnProgressState {
  if (typeof window === 'undefined') return EMPTY_STATE;
  return loadProgress(window.localStorage.getItem(LEARN_PROGRESS_STORAGE_KEY));
}

function writeState(state: LearnProgressState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LEARN_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new CustomEvent(LEARN_PROGRESS_EVENT, { detail: state }));
}

export function useLearnProgress() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const mutate = useCallback((mutator: (state: LearnProgressState) => LearnProgressState) => {
    const next = mutator(readState());
    writeState(next);
  }, []);

  /** Register a visit so "firstVisitedAt" marks when learning began. */
  const touchCourse = useCallback(
    (slug: string) => {
      mutate((current) => {
        const existing = current[slug];
        if (existing) return current; // already enrolled
        const now = new Date().toISOString();
        return { ...current, [slug]: { completed: [], firstVisitedAt: now, lastActivityAt: now } };
      });
    },
    [mutate]
  );

  const setLessonComplete = useCallback(
    (slug: string, lessonId: string, complete: boolean) => {
      mutate((current) => {
        const now = new Date().toISOString();
        const entry: CourseProgress = current[slug] ?? { completed: [], firstVisitedAt: now, lastActivityAt: now };
        const completed = complete
          ? Array.from(new Set([...entry.completed, lessonId]))
          : entry.completed.filter((id) => id !== lessonId);
        return { ...current, [slug]: { ...entry, completed, lastActivityAt: now } };
      });
    },
    [mutate]
  );

  const recordQuizResult = useCallback(
    (slug: string, score: number, total: number, passScore: number) => {
      mutate((current) => {
        const now = new Date().toISOString();
        const entry: CourseProgress = current[slug] ?? { completed: [], firstVisitedAt: now, lastActivityAt: now };
        return {
          ...current,
          [slug]: {
            ...entry,
            lastActivityAt: now,
            quiz: { passed: score >= passScore, score, total, takenAt: now },
          },
        };
      });
    },
    [mutate]
  );

  const resetCourse = useCallback(
    (slug: string) => {
      mutate((current) => {
        if (!current[slug]) return current;
        const next = { ...current };
        delete next[slug];
        return next;
      });
    },
    [mutate]
  );

  return { state, touchCourse, setLessonComplete, recordQuizResult, resetCourse };
}
