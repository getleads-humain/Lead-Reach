import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Github,
  GraduationCap,
  Layers,
  ListChecks,
  Sparkles,
} from 'lucide-react';
import { COURSE_META, COURSE_META_BY_SLUG } from '@/lib/learn/course-meta';
import { COURSE_STATS, COURSE_UNITS } from '@/lib/learn/course-units';
import { CourseSyllabus } from '@/components/learn/course-syllabus';
import { CourseQuiz } from '@/components/learn/course-quiz';
import { CourseCertificate } from '@/components/learn/course-certificate';
import { LearnVisitTracker } from '@/components/learn/learn-visit-tracker';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): { slug: string }[] {
  return COURSE_META.map((course) => ({ slug: course.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = COURSE_META_BY_SLUG[slug];
  if (!course) return {};
  const stats = COURSE_STATS[slug];
  return {
    title: `${course.title} — Free Course with Certificate | LeadReach AI University`,
    description: `${course.description.slice(0, 155).replace(/\..*$/, '.')} ${stats.lessons} lessons, ${stats.units} units, graduation quiz and certificate — free, by Hugging Face.`,
    alternates: { canonical: `/learn/${slug}` },
    openGraph: {
      title: `${course.title} — Free ${course.level} AI Course`,
      description: course.tagline,
      type: 'article',
      url: `/learn/${slug}`,
    },
  };
}

export default async function CoursePage({ params }: PageProps) {
  const { slug } = await params;
  const course = COURSE_META_BY_SLUG[slug];
  if (!course) notFound();

  const units = COURSE_UNITS[slug] ?? [];
  const stats = COURSE_STATS[slug] ?? { units: units.length, lessons: 0 };

  const courseJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: course.description,
    educationalLevel: course.level,
    isAccessibleForFree: true,
    teaches: course.outcomes,
    coursePrerequisites: course.prerequisites,
    provider: {
      '@type': 'Organization',
      name: 'Hugging Face',
      sameAs: 'https://huggingface.co',
    },
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      courseWorkload: course.effort,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(courseJsonLd) }}
      />
      <LearnVisitTracker slug={slug} />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_45%_at_50%_0%,rgba(16,185,129,0.10),transparent)]" />
        <div className="relative mx-auto max-w-5xl px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:px-8">
          <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/" className="transition-colors hover:text-foreground">
                  Home
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href="/learn" className="transition-colors hover:text-foreground">
                  AI University
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-medium text-foreground">
                {course.title}
              </li>
            </ol>
          </nav>

          <div className="mt-6 flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                {course.category} · {course.level}
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                {course.title}
              </h1>
              <p className="mt-2 text-base font-medium text-muted-foreground">{course.tagline}</p>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {course.description}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={course.hfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
                >
                  Read on Hugging Face <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href={course.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-border/50 bg-card/60 px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-emerald-500/40 hover:text-emerald-500"
                >
                  <Github className="h-4 w-4" /> Source repo
                </a>
              </div>
            </div>

            {/* Facts card */}
            <aside className="shrink-0 rounded-2xl border border-border/40 bg-card/60 p-5 lg:w-72">
              <dl className="grid grid-cols-2 gap-4 lg:grid-cols-1">
                <div className="flex items-center gap-3">
                  <Layers className="h-4 w-4 shrink-0 text-emerald-500" />
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Units</dt>
                    <dd className="text-sm font-semibold tabular-nums text-foreground">{stats.units}</dd>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <BookOpen className="h-4 w-4 shrink-0 text-emerald-500" />
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Lessons</dt>
                    <dd className="text-sm font-semibold tabular-nums text-foreground">{stats.lessons}</dd>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="h-4 w-4 shrink-0 text-emerald-500" />
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Effort</dt>
                    <dd className="text-sm font-semibold text-foreground">{course.effort}</dd>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <GraduationCap className="h-4 w-4 shrink-0 text-emerald-500" />
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Certificate</dt>
                    <dd className="text-sm font-semibold text-foreground">Quiz + syllabus</dd>
                  </div>
                </div>
              </dl>

              <div className="mt-5 border-t border-border/20 pt-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" /> You will learn
                </p>
                <ul className="mt-2.5 space-y-2">
                  {course.outcomes.map((outcome) => (
                    <li key={outcome} className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      {outcome}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 border-t border-border/20 pt-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <ListChecks className="h-3.5 w-3.5 text-emerald-500" /> Prerequisites
                </p>
                <ul className="mt-2.5 space-y-1.5">
                  {course.prerequisites.map((prereq) => (
                    <li key={prereq} className="text-xs leading-relaxed text-muted-foreground">
                      — {prereq}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* ── Syllabus (lesson tracking) ── */}
      <div className="pb-14">
        <CourseSyllabus
          slug={course.slug}
          title={course.title}
          units={units}
          passScore={course.quiz.passScore}
        />
      </div>

      {/* ── Graduation quiz ── */}
      <div className="pb-14">
        <CourseQuiz slug={course.slug} quiz={course.quiz} totalLessons={stats.lessons} />
      </div>

      {/* ── Certificate ── */}
      <div className="pb-16">
        <CourseCertificate slug={course.slug} title={course.title} totalLessons={stats.lessons} />
      </div>

      {/* ── Back to university ── */}
      <div className="pb-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/learn"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-emerald-500"
          >
            <ArrowLeft className="h-4 w-4" /> Back to the AI University catalog
          </Link>
        </div>
      </div>
    </>
  );
}
