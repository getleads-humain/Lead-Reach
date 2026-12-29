'use client';

/**
 * Registers a first visit for a course (firstVisitedAt) so the learner's
 * "My Learning" timeline knows when studying began. No-ops when the course
 * was already visited.
 */

import { useEffect } from 'react';
import { useLearnProgress } from '@/hooks/use-learn-progress';

export function LearnVisitTracker({ slug }: { slug: string }) {
  const { touchCourse } = useLearnProgress();

  useEffect(() => {
    // Deferred by one tick so the store change (and its subscriber
    // re-renders) never lands while React is still hydrating/mounting —
    // that would trip "state update on a component that hasn't mounted".
    const id = window.setTimeout(() => touchCourse(slug), 0);
    return () => window.clearTimeout(id);
  }, [touchCourse, slug]);

  return null;
}
