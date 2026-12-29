import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Award, BookOpen, GraduationCap, Heart, Layers, MousePointerClick, Rocket } from 'lucide-react';
import { COURSE_INDEX, LEARN_STATS } from '@/lib/learn/course-index';
import { LearnCatalog } from '@/components/learn/learn-catalog';
import { MyLearning } from '@/components/learn/my-learning';

export const metadata: Metadata = {
  title: 'Learn AI for Free — LLMs, Agents, Robotics, Diffusion & More | LeadReach AI University',
  description:
    'A free online AI university: 13 hands-on courses on large language models, AI agents, reinforcement learning, diffusion models, computer vision, audio, 3D, robotics and games — with lesson tracking, graduation quizzes and certificates. All course material by Hugging Face.',
  keywords: [
    'free AI course',
    'learn machine learning',
    'LLM course',
    'AI agents course',
    'reinforcement learning course',
    'diffusion models course',
    'computer vision course',
    'audio transformers',
    'robotics course LeRobot',
    'Hugging Face courses',
    'AI certificate free',
  ],
  alternates: { canonical: '/learn' },
  openGraph: {
    title: 'LeadReach AI University — Free Online AI Courses',
    description:
      '13 free, hands-on AI courses with progress tracking, graduation quizzes and certificates. Course material by Hugging Face, open to everyone.',
    type: 'website',
    url: '/learn',
  },
};

/** JSON-LD: Course catalog with Hugging Face as the provider/author. */
function LearnJsonLd() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'LeadReach AI University — Free AI Courses',
    description:
      '13 free, hands-on AI courses built from Hugging Face public course material.',
    itemListElement: COURSE_INDEX.map((course, position) => ({
      '@type': 'ListItem',
      position: position + 1,
      item: {
        '@type': 'Course',
        name: course.title,
        description: course.tagline,
        url: `https://lead-reach.ai/learn/${course.slug}`,
        provider: {
          '@type': 'Organization',
          name: 'Hugging Face',
          sameAs: 'https://huggingface.co',
        },
        educationalLevel: course.level,
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      },
    })),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

const METHOD = [
  {
    icon: MousePointerClick,
    title: '1. Open the Learn hub',
    text: 'The transparent wheel in the bottom-right corner of any public page opens the university. No signup, no paywall — everything is open to the public.',
  },
  {
    icon: BookOpen,
    title: '2. Study each lesson',
    text: 'Every lesson links straight to the canonical material on Hugging Face, plus the open-source repository it comes from — read, watch and code along.',
  },
  {
    icon: Layers,
    title: '3. Track your progress',
    text: 'Tick lessons off as you finish them. Your syllabus progress, status and resume point are saved privately in your browser.',
  },
  {
    icon: Award,
    title: '4. Graduate',
    text: 'Pass the 5-question graduation quiz, reach 100% of the syllabus, and your certificate of completion is unlocked — with full credit to Hugging Face.',
  },
];

export default function LearnHomePage() {
  const stats = [
    { label: 'Free courses', value: LEARN_STATS.courses },
    { label: 'Units', value: LEARN_STATS.units },
    { label: 'Hands-on lessons', value: LEARN_STATS.lessons },
    { label: 'Cost', value: '$0' },
  ];

  return (
    <>
      <LearnJsonLd />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(16,185,129,0.12),transparent)]" />
        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-16 text-center sm:px-6 sm:pt-20 lg:px-8">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <GraduationCap className="h-3.5 w-3.5" />
            LeadReach AI University — open to everyone
          </div>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Learn AI from{' '}
            <span className="text-gradient">the world&apos;s best free courses</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            A premium, graduate-style digital classroom experience built on top of{' '}
            <a
              href="https://huggingface.co/learn"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-500 hover:underline"
            >
              Hugging Face&apos;s
            </a>{' '}
            open course material: full syllabi, lesson-level progress tracking,
            graduation quizzes and certificates of completion.
          </p>

          <div className="mx-auto mt-8 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-border/40 bg-card/60 px-4 py-3"
              >
                <p className="text-2xl font-bold tabular-nums text-foreground">{stat.value}</p>
                <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="#catalog"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
            >
              Browse the catalog <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/learn/llm-course"
              className="inline-flex items-center gap-2 rounded-xl border border-border/50 bg-card/60 px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:border-emerald-500/40 hover:text-emerald-500"
            >
              <Rocket className="h-4 w-4" /> Start with the LLM Course
            </Link>
          </div>
        </div>
      </section>

      {/* ── My Learning (local progress) ── */}
      <div className="pb-14">
        <MyLearning courses={COURSE_INDEX} />
      </div>

      {/* ── Catalog ── */}
      <div id="catalog" className="scroll-mt-24 pb-16">
        <LearnCatalog courses={COURSE_INDEX} />
      </div>

      {/* ── How learning works ── */}
      <section aria-labelledby="method-heading" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <h2 id="method-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
          How the classroom works
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Real learning is measured, not assumed. Every course follows the same
          study → track → verify → graduate loop, so you always know what you
          have learned and what comes next.
        </p>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {METHOD.map((step) => (
            <div
              key={step.title}
              className="rounded-2xl border border-border/40 bg-card/60 p-5 transition-colors hover:border-emerald-500/30"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                <step.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-foreground">{step.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Credits ── */}
      <section aria-labelledby="credits-heading" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-border/40 bg-gradient-to-br from-amber-500/5 via-card/60 to-emerald-500/5 p-8 text-center sm:p-10">
          <Heart className="mx-auto h-6 w-6 text-amber-500" />
          <h2 id="credits-heading" className="mt-4 text-xl font-bold text-foreground sm:text-2xl">
            100% of the credit goes to Hugging Face
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Every course, chapter, notebook and video in this university was
            created by the Hugging Face team and its open-source community, and
            is published for free at{' '}
            <a
              href="https://huggingface.co/learn"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-500 hover:underline"
            >
              huggingface.co/learn
            </a>
            . LeadReach simply wraps that material in a friendlier classroom —
            syllabus tracking, graduation quizzes and certificates — to help
            share it with as many people as possible. All course names,
            trademarks and content belong to their authors.
          </p>
          <a
            href="https://huggingface.co/learn"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-2.5 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
          >
            Visit Hugging Face Learn <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>
    </>
  );
}
