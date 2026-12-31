'use client';

import React from 'react';
import Link from 'next/link';
import { MarketingLayout } from '@/components/marketing/marketing-layout';
import { SplineBackground } from '@/components/spline-background';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Zap,
  Search,
  Database,
  Globe,
  Target,
  Mail,
  GitBranch,
  BarChart3,
  Brain,
  ArrowRight,
  Play,
  Check,
  Star,
  Users,
  TrendingUp,
  Shield,
  Sparkles,
  Layers,
  Network,
  ChevronRight,
  MessageSquareHeart,
  CalendarCheck,
  Instagram,
  Facebook,
  DollarSign,
  ArrowDown,
  FlaskConical,
  Cog,
  Reply,
  MessageCircle,
  PhoneCall,
} from 'lucide-react';

const faqStructuredData = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is LeadReach AI and how does it work?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "LeadReach AI is an agentic B2B lead generation platform that deploys 8 specialized AI agents — Atlas (Orchestrator), Scout (Discovery), Forge (Enrichment), Sage (Research), Judge (Qualification), Bard (Outreach), Flow (Pipeline), and Echo (Reporting) — to autonomously discover, enrich, qualify, and engage leads across 17+ channels. You define your Ideal Customer Profile, deploy the agents, and they run the pipeline end-to-end while you monitor everything in a real-time workspace dashboard.",
      },
    },
    {
      "@type": "Question",
      name: "Is there a free trial? What's included?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes — a 14-day free trial on all paid plans with full feature access, no credit card required. You get all 8 AI agents, all 17+ research channels, enrichment and scoring, outreach composition, and the complete pipeline workspace. After the trial you can subscribe or move to the free Launchpad plan (2 agents, 100 leads/month), and every paid plan carries a 30-day money-back guarantee.",
      },
    },
    {
      "@type": "Question",
      name: "What kind of results can I expect, and how quickly?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Typical benchmarks from the customer base: 5-10x more qualified leads discovered per week than manual prospecting, 3x higher outreach reply rates from deep personalization, and 60% less time spent on research and list building. First qualified leads usually appear within 24 hours of pipeline deployment, a fully enriched pipeline of 500+ leads in 2-4 weeks, and closed revenue attribution in 4-8 weeks.",
      },
    },
    {
      "@type": "Question",
      name: "How do the 8 AI agents work together?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Atlas coordinates the workflow: Scout finds prospects matching your ICP across 17+ channels, Forge enriches their profiles with firmographic and technographic data, Sage performs deep company research, Judge scores and qualifies each lead against your ICP, Bard crafts personalized outreach, Flow manages pipeline stages and follow-ups, and Echo analyzes results and feeds insights back. The result is an SDR team that works 24/7 with full visibility for you.",
      },
    },
  ],
};

const TRUSTED_COMPANIES = [
  'TechCorp', 'FinEdge', 'DataVault', 'ScaleUp', 'NexusAI',
  'CloudPeak', 'GrowthLabs', 'SalesForge',
];

const FEATURES = [
  {
    icon: Search,
    title: 'Multi-Channel Research',
    description: 'AI agents research leads across 17+ channels including LinkedIn, Twitter, GitHub, Reddit, YouTube, and the open web simultaneously.',
    color: '#10B981',
    bgClass: 'bg-emerald-500/10',
    textClass: 'text-emerald-400',
  },
  {
    icon: Database,
    title: 'Data Enrichment',
    description: 'Automatically enrich lead profiles with firmographics, contact details, social presence, and technographic data from multiple sources.',
    color: '#3B82F6',
    bgClass: 'bg-blue-500/10',
    textClass: 'text-blue-400',
  },
  {
    icon: Target,
    title: 'Lead Scoring',
    description: 'Intelligent scoring engine evaluates leads against your ideal customer profile, prioritizing high-conversion opportunities.',
    color: '#F59E0B',
    bgClass: 'bg-amber-500/10',
    textClass: 'text-amber-400',
  },
  {
    icon: Mail,
    title: 'AI Outreach',
    description: 'Craft hyper-personalized outreach messages and multi-step sequences that adapt based on engagement signals and responses.',
    color: '#EC4899',
    bgClass: 'bg-pink-500/10',
    textClass: 'text-pink-400',
  },
  {
    icon: GitBranch,
    title: 'Pipeline Management',
    description: 'Automated pipeline tracking with intelligent stage transitions, follow-up scheduling, and nurture campaign orchestration.',
    color: '#6366F1',
    bgClass: 'bg-indigo-500/10',
    textClass: 'text-indigo-400',
  },
  {
    icon: BarChart3,
    title: 'Analytics & Reports',
    description: 'Real-time dashboards and AI-generated reports with actionable insights on campaign performance, agent efficiency, and ROI.',
    color: '#EF4444',
    bgClass: 'bg-red-500/10',
    textClass: 'text-red-400',
  },
];

const PRICING_TIERS = [
  {
    name: 'Launchpad',
    price: '$0',
    period: '/mo',
    description: 'Explore AI-powered lead generation at zero cost — forever. Perfect for testing the waters before committing.',
    features: [
      '2 AI Agents (Orchestrator + Prospect Discovery)',
      '100 leads/month',
      '3 research channels',
      'Basic ICP Builder & Lead Scoring',
      '1 user seat',
      'Email support',
    ],
    cta: 'Get Started Free',
    highlighted: false,
    track: 'b2b' as const,
    badge: 'Free Forever',
  },
  {
    name: 'Scout',
    price: '$149',
    period: '/mo',
    description: 'For solo founders and small teams starting their outbound journey.',
    features: [
      '3 AI Agents',
      '1,000 leads/month',
      '5 research channels',
      'ICP Builder & Lead Scoring',
      'Basic Enrichment',
      'Email Outreach',
      '1 user seat',
    ],
    cta: 'Start Free Trial',
    highlighted: false,
    track: 'b2b' as const,
    badge: null,
  },
  {
    name: 'Command',
    price: '$399',
    period: '/mo',
    description: 'For growing teams scaling outbound with AI-powered automation.',
    features: [
      '8 AI Agents',
      '10,000+ leads/month',
      'All 17+ channels',
      'Advanced ICP & multi-dimensional scoring',
      'Deep enrichment & Competitive intel',
      'Multi-step outreach (email + LinkedIn)',
      '5 user seats & A/B testing',
    ],
    cta: 'Start Free Trial',
    highlighted: true,
    track: 'b2b' as const,
    badge: 'Most Popular',
  },
  {
    name: "Founders' Pass",
    price: '$2,497',
    period: 'one-time',
    description: 'One payment. Full Command-tier power. Forever. No recurring bills, ever.',
    features: [
      'All 8 AI Agents — forever',
      '15,000 leads/month — lifetime',
      'All 17+ channels — lifetime',
      'Advanced ICP, scoring & enrichment',
      'Multi-step outreach & Pipeline management',
      '5 user seats & GHL/CRM integrations',
      'API access & Priority support — forever',
      'All future platform updates included',
    ],
    cta: 'Get Lifetime Access',
    highlighted: true,
    track: 'b2b' as const,
    badge: 'Lifetime Deal',
  },
];

const TESTIMONIALS = [
  {
    quote: "LeadReach AI transformed our outbound pipeline. We went from manually sourcing 50 leads a week to having 500 qualified leads delivered automatically. The AI agents are like having an entire SDR team that never sleeps.",
    name: 'Sarah Chen',
    title: 'VP of Sales, TechCorp',
    avatar: 'SC',
  },
  {
    quote: "The multi-channel research capability is incredible. Our agents found prospects on LinkedIn, GitHub, and industry forums that we never would have discovered. Our close rate increased by 3x in just two months.",
    name: 'Marcus Rodriguez',
    title: 'Head of Growth, ScaleUp',
    avatar: 'MR',
  },
  {
    quote: "What used to take our team 20 hours a week now happens autonomously. The Orchestrator agent coordinates everything perfectly, and the personalized outreach messages feel genuinely human. This is the future of B2B sales.",
    name: 'Aisha Patel',
    title: 'CEO, NexusAI',
    avatar: 'AP',
  },
];

const AGENT_PREVIEW = [
  { icon: Brain, name: 'Orchestrator', desc: 'Coordinates all agents', color: '#8B5CF6', bgClass: 'bg-violet-500/10', textClass: 'text-violet-400' },
  { icon: Search, name: 'Prospect Discovery', desc: 'Finds leads across 17+ channels', color: '#10B981', bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400' },
  { icon: Database, name: 'Data Enrichment', desc: 'Enriches with firmographics & contacts', color: '#3B82F6', bgClass: 'bg-blue-500/10', textClass: 'text-blue-400' },
  { icon: Globe, name: 'Web Research', desc: 'Deep research on companies & markets', color: '#06B6D4', bgClass: 'bg-cyan-500/10', textClass: 'text-cyan-400' },
  { icon: Target, name: 'Lead Qualification', desc: 'Scores & qualifies by ICP criteria', color: '#F59E0B', bgClass: 'bg-amber-500/10', textClass: 'text-amber-400' },
  { icon: Mail, name: 'Outreach Composer', desc: 'Crafts personalized messages', color: '#EC4899', bgClass: 'bg-pink-500/10', textClass: 'text-pink-400' },
  { icon: GitBranch, name: 'Pipeline Manager', desc: 'Manages stages & follow-ups', color: '#6366F1', bgClass: 'bg-indigo-500/10', textClass: 'text-indigo-400' },
  { icon: BarChart3, name: 'Report Generator', desc: 'Generates analytics & insights', color: '#EF4444', bgClass: 'bg-red-500/10', textClass: 'text-red-400' },
];

export default function LandingPage() {
  return (
    <MarketingLayout>
      {/* Spline 3D Interactive Background — fixed, centered, stays visible during scroll */}
      <SplineBackground />

      {/* Landing page content — above Spline, pointer-events pass through to Spline */}
      <div className="landing-content">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        {/* Grid Background */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(0,0,0,.04)_1px,transparent_1px),linear-gradient(90deg,rgba(0,0,0,.04)_1px,transparent_1px)] dark:bg-[linear-gradient(rgba(255,255,255,.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.02)_1px,transparent_1px)] bg-[size:64px_64px]" />
        {/* Radial glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[600px] bg-emerald-500/5 rounded-full blur-[120px]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-20 pb-24 lg:pt-32 lg:pb-36">
          <div className="text-center max-w-4xl mx-auto">
            <Badge className="mb-6 bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/15">
              <Sparkles className="h-3 w-3 mr-1" />
              The #1 AI Setter for Agencies, Coaches &amp; Consultants
            </Badge>

            <h1 className="text-4xl sm:text-5xl lg:text-7xl font-bold text-foreground leading-tight tracking-tight">
              AI Sales Agents That Qualify &amp; Book{' '}
              <span className="text-gradient">While You Sleep</span>
            </h1>

            <p className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Outperform human setters. 30-40% conversion vs 10-20%. 10,000+ leads/day. $97/mo vs $2,000/mo. Deploy AI sales agents that qualify, book, and follow up on autopilot.
            </p>

            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" asChild className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white font-semibold glow-emerald text-base px-8 h-12">
                <Link href="/app">
                  Start Free Trial
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="border-border/50 text-foreground hover:bg-secondary/50 text-base px-8 h-12">
                <Play className="mr-2 h-4 w-4" />
                Watch Demo
              </Button>
              {/* Email Ops Console — founder-only agentic mail system (15 dedicated agent inboxes) */}
              <Button
                size="lg"
                variant="outline"
                asChild
                className="group gap-2 border-violet-500/40 bg-gradient-to-r from-violet-500/10 to-sky-500/10 text-violet-600 dark:text-violet-300 hover:from-violet-500/20 hover:to-sky-500/20 hover:border-violet-400/60 hover:text-violet-700 dark:hover:text-violet-200 text-base px-8 h-12 transition-all duration-300"
              >
                <Link href="/email-ops">
                  <Mail className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5" />
                  Email Ops Console
                  <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-600/90 dark:text-violet-300/90">
                    <Shield className="h-2.5 w-2.5" />
                    Founder
                  </span>
                </Link>
              </Button>
              {/* Comms Ops Console — founder-only SMS & voice ops (AgenticMail) */}
              <Button
                size="lg"
                variant="outline"
                asChild
                className="group gap-2 border-emerald-500/40 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 text-emerald-600 dark:text-emerald-300 hover:from-emerald-500/20 hover:to-teal-500/20 hover:border-emerald-400/60 hover:text-emerald-700 dark:hover:text-emerald-200 text-base px-8 h-12 transition-all duration-300"
              >
                <Link href="/comms-ops">
                  <PhoneCall className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5" />
                  Comms Ops
                  <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600/90 dark:text-emerald-300/90">
                    <Shield className="h-2.5 w-2.5" />
                    SMS · Voice
                  </span>
                </Link>
              </Button>
            </div>

            {/* Stats */}
            <div className="mt-16 grid grid-cols-3 gap-8 max-w-lg mx-auto">
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-foreground">17+</div>
                <div className="text-xs text-muted-foreground mt-1">Channels</div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-foreground">30-40%</div>
                <div className="text-xs text-muted-foreground mt-1">Conversion Rate</div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-foreground">10,000+</div>
                <div className="text-xs text-muted-foreground mt-1">Leads/Day</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trusted By Section */}
      <section className="border-y border-border/20 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-center text-xs text-muted-foreground uppercase tracking-widest mb-8">
            Trusted by forward-thinking teams
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6">
            {TRUSTED_COMPANIES.map((company) => (
              <span key={company} className="text-sm font-semibold text-muted-foreground/50 tracking-wider uppercase">
                {company}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
              How It Works
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Three steps to{' '}
              <span className="text-gradient">autonomous lead generation</span>
            </h2>
            <p className="mt-4 text-muted-foreground">
              Set up once, let AI agents handle the rest. Your pipeline runs 24/7.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12">
            {[
              {
                step: '01',
                icon: Target,
                title: 'Define Your ICP',
                description: 'Tell us your ideal customer profile — industry, company size, location, tech stack, and buying signals. Our agents use this as their North Star.',
                color: '#10B981',
                bgClass: 'bg-emerald-500/10',
                textClass: 'text-emerald-400',
              },
              {
                step: '02',
                icon: Brain,
                title: 'AI Agents Research & Enrich',
                description: '8 specialized agents collaborate to discover prospects across 17+ channels, enrich their profiles with real-time data, and score them against your criteria.',
                color: '#8B5CF6',
                bgClass: 'bg-violet-500/10',
                textClass: 'text-violet-400',
              },
              {
                step: '03',
                icon: TrendingUp,
                title: 'Qualified Leads Delivered',
                description: 'Hot leads arrive in your pipeline with personalized outreach already composed. You review, approve, and watch meetings book themselves.',
                color: '#F59E0B',
                bgClass: 'bg-amber-500/10',
                textClass: 'text-amber-400',
              },
            ].map((item, i) => (
              <div key={i} className="relative group">
                <Card className="card-premium border-border/30 bg-card/50 h-full">
                  <CardContent className="p-6 lg:p-8">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="text-3xl font-bold text-muted-foreground/20">{item.step}</div>
                      <div
                        className={`rounded-lg p-2.5 ${item.bgClass} ${item.textClass}`}
                      >
                        <item.icon className="h-6 w-6" />
                      </div>
                    </div>
                    <h3 className="text-lg font-semibold text-foreground mb-2">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
                  </CardContent>
                </Card>
                {i < 2 && (
                  <div className="hidden md:flex absolute -right-6 top-1/2 -translate-y-1/2 text-muted-foreground/30">
                    <ChevronRight className="h-6 w-6" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Setter Advantage */}
      <section className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
              AI Setter Advantage
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              AI agents that outperform human setters.{' '}
              <span className="text-gradient">At a fraction of the cost.</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Increase Conversions */}
            <Card className="card-premium border-border/30 bg-card/50 text-center">
              <CardContent className="p-6 lg:p-8">
                <div className="rounded-xl p-3 inline-flex mx-auto mb-4 bg-emerald-500/10 text-emerald-400">
                  <TrendingUp className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-4">Increase Conversions</h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-sm text-muted-foreground">Human setter average</div>
                    <div className="text-2xl font-bold text-red-400">10-20%</div>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <ArrowDown className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">AI setter average</div>
                    <div className="text-2xl font-bold text-emerald-400">30-40%</div>
                  </div>
                </div>
              </CardContent>
            </Card>
            {/* Reduce Expenses */}
            <Card className="card-premium border-border/30 bg-card/50 text-center">
              <CardContent className="p-6 lg:p-8">
                <div className="rounded-xl p-3 inline-flex mx-auto mb-4 bg-cyan-500/10 text-cyan-400">
                  <DollarSign className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-4">Reduce Expenses</h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-sm text-muted-foreground">1 human setter</div>
                    <div className="text-2xl font-bold text-red-400">$2,000/mo</div>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <ArrowDown className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">Unlimited AI setters</div>
                    <div className="text-2xl font-bold text-cyan-400">$97-297/mo</div>
                  </div>
                </div>
              </CardContent>
            </Card>
            {/* Maximize Capacity */}
            <Card className="card-premium border-border/30 bg-card/50 text-center">
              <CardContent className="p-6 lg:p-8">
                <div className="rounded-xl p-3 inline-flex mx-auto mb-4 bg-violet-500/10 text-violet-400">
                  <Zap className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-4">Maximize Capacity</h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-sm text-muted-foreground">Human capacity</div>
                    <div className="text-2xl font-bold text-red-400">150/day</div>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <ArrowDown className="h-4 w-4 text-violet-400" />
                  </div>
                  <div>
                    <div className="text-sm text-muted-foreground">AI setter capacity</div>
                    <div className="text-2xl font-bold text-violet-400">10,000+/day</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Conversational AI Booking */}
      <section className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
              Conversational Booking
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Say goodbye to booking links.{' '}
              <span className="text-gradient">Hello, conversational booking.</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { title: 'Human-like Scheduling', desc: 'AI guides prospects to book naturally through conversation. No awkward forms or links — just smooth, intelligent dialogue that feels genuinely personal.', icon: MessageSquareHeart, bgClass: 'bg-emerald-500/10', textClass: 'text-emerald-400' },
              { title: 'Real-time Calendar Sync', desc: 'Knows your availability and confirms instantly. Your AI setter checks your calendar in real-time and proposes slots that work for both parties.', icon: CalendarCheck, bgClass: 'bg-blue-500/10', textClass: 'text-blue-400' },
              { title: 'Zero Friction Booking', desc: 'From "interested" to "booked" in one conversation. No redirects, no scheduling pages, no abandoned bookings. Just seamless appointment setting.', icon: Zap, bgClass: 'bg-amber-500/10', textClass: 'text-amber-400' },
            ].map((item, i) => (
              <Card key={i} className="card-premium border-border/30 bg-card/50">
                <CardContent className="p-6">
                  <div className={`rounded-lg p-2.5 inline-flex mb-4 ${item.bgClass} ${item.textClass}`}>
                    <item.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground mb-2">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Channel Messaging */}
      <section className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
                Multi-Channel
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
                Every channel connected.{' '}
              <span className="text-gradient">One unified inbox.</span>
              </h2>
              <p className="text-muted-foreground mb-8">
                SMS, WhatsApp, Instagram, and Facebook Messenger — all in one place. Native GoHighLevel integration means setup in minutes, not hours.
              </p>
              <div className="space-y-4">
                {[
                  { channel: 'SMS', desc: 'Direct text messaging with 98% open rates', icon: MessageCircle },
                  { channel: 'WhatsApp', desc: 'Global reach with 2B+ users worldwide', icon: MessageCircle },
                  { channel: 'Instagram DM', desc: 'Meet prospects where they scroll', icon: Instagram },
                  { channel: 'Facebook Messenger', desc: 'Capture leads from your pages instantly', icon: Facebook },
                ].map((ch, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-lg border border-border/30 bg-secondary/15 p-3">
                    <div className="rounded-lg p-2 bg-emerald-500/10 text-emerald-400">
                      <ch.icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-foreground/90">{ch.channel}</div>
                      <div className="text-xs text-muted-foreground">{ch.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <Card className="card-premium border-emerald-500/20 bg-gradient-to-br from-emerald-500/5 to-transparent">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="rounded-lg p-2 bg-emerald-500/15 text-emerald-400">
                      <Layers className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground">GoHighLevel Integration</h3>
                      <p className="text-xs text-muted-foreground">Native connection — setup in minutes</p>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">Direct GHL integration means all your conversations, contacts, and calendar sync seamlessly. More CRM integrations launching soon.</p>
                </CardContent>
              </Card>
              <Card className="card-premium border-border/30 bg-card/50">
                <CardContent className="p-6">
                  <h3 className="font-semibold text-foreground mb-3">Platform Features</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'A/B Split Testing', icon: FlaskConical },
                      { label: 'Custom AI Tasks', icon: Cog },
                      { label: 'Follow-up System', icon: Reply },
                      { label: 'Sub-Accounts', icon: Users },
                      { label: '17+ Languages', icon: Globe },
                      { label: 'Analytics', icon: BarChart3 },
                    ].map((feat, i) => (
                      <div key={i} className="flex items-center gap-2 text-sm">
                        <feat.icon className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span className="text-muted-foreground">{feat.label}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
              Features
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Everything you need for{' '}
              <span className="text-gradient">intelligent lead generation</span>
            </h2>
            <p className="mt-4 text-muted-foreground">
              A complete platform powered by AI agents that work together autonomously.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feature, i) => (
              <Card key={i} className="card-premium border-border/30 bg-card/50 group">
                <CardContent className="p-6">
                  <div
                    className={`rounded-lg p-2.5 inline-flex mb-4 ${feature.bgClass} ${feature.textClass}`}
                  >
                    <feature.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Agent Showcase Section */}
      <section className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
              AI Workforce
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Meet your{' '}
              <span className="text-gradient">AI sales agents</span>
            </h2>
            <p className="mt-4 text-muted-foreground">
              8 specialized agents that collaborate autonomously to deliver qualified leads.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6">
            {AGENT_PREVIEW.map((agent) => (
              <Card key={agent.name} className="card-premium border-border/30 bg-card/50 text-center group">
                <CardContent className="p-4 lg:p-6">
                  <div
                    className={`rounded-xl p-3 inline-flex mx-auto mb-3 ${agent.bgClass} ${agent.textClass}`}
                  >
                    <agent.icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-sm font-semibold text-foreground mb-1">{agent.name}</h3>
                  <p className="text-xs text-muted-foreground">{agent.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-10 text-center">
            <Button variant="outline" asChild className="border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/30 transition-all duration-200">
              <Link href="/app">
                Explore All Agents
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
              Pricing
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Simple, transparent{' '}
              <span className="text-gradient">pricing</span>
            </h2>
            <p className="mt-4 text-muted-foreground">
              Start free, scale as you grow. No hidden fees, no long-term contracts.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6 max-w-6xl mx-auto">
            {PRICING_TIERS.map((tier, i) => (
              <Card
                key={i}
                className={`card-premium border-border/30 bg-card/50 relative ${
                  tier.highlighted ? 'border-emerald-500/30 ring-1 ring-emerald-500/20' : ''
                }`}
              >
                {tier.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className={`border-0 font-semibold ${
                      tier.badge === 'Lifetime Deal'
                        ? 'bg-amber-500 text-amber-950 dark:text-white'
                        : 'bg-emerald-500 text-emerald-950 dark:text-white'
                    }`}>
                      {tier.badge}
                    </Badge>
                  </div>
                )}
                <CardContent className="p-6 lg:p-8">
                  <h3 className="text-lg font-semibold text-foreground">{tier.name}</h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-4xl font-bold text-foreground">{tier.price}</span>
                    <span className="text-sm text-muted-foreground">{tier.period}</span>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">{tier.description}</p>

                  <ul className="mt-6 space-y-3">
                    {tier.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-sm">
                        <Check className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                        <span className="text-muted-foreground">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    asChild
                    className={`mt-8 w-full font-semibold transition-all duration-200 ${
                      tier.highlighted
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white glow-emerald-sm'
                        : 'bg-secondary hover:bg-secondary/80 text-foreground'
                    }`}
                  >
                    <Link href="/pricing">{tier.cta}</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="outline" className="mb-4 border-emerald-500/20 text-emerald-400">
              Testimonials
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Loved by{' '}
              <span className="text-gradient">sales teams</span>
            </h2>
            <p className="mt-4 text-muted-foreground">
              Hear from teams that transformed their lead generation with LeadReach AI.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((testimonial, i) => (
              <Card key={i} className="card-premium border-border/30 bg-card/50">
                <CardContent className="p-6">
                  <div className="flex items-center gap-1 mb-4">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className="h-3.5 w-3.5 fill-emerald-400 text-emerald-400" />
                    ))}
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                    &ldquo;{testimonial.quote}&rdquo;
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-emerald-500/10 flex items-center justify-center text-xs font-bold text-emerald-400">
                      {testimonial.avatar}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-foreground">{testimonial.name}</div>
                      <div className="text-xs text-muted-foreground">{testimonial.title}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ — GEO/SEO: question-based headings, liftable answers, FAQPage JSON-LD */}
      <section className="py-20 lg:py-24 border-t border-border/20" aria-labelledby="faq-heading">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 id="faq-heading" className="text-3xl sm:text-4xl font-bold text-foreground">
              Frequently asked questions about our{' '}
              <span className="text-gradient">AI sales agents</span>
            </h2>
          </div>
          <div className="space-y-10">
            <div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                What is LeadReach AI and how does it work?
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                LeadReach AI is an agentic B2B lead generation platform that deploys 8 specialized AI
                agents — Atlas (Orchestrator), Scout (Discovery), Forge (Enrichment), Sage (Research),
                Judge (Qualification), Bard (Outreach), Flow (Pipeline), and Echo (Reporting) — to
                autonomously discover, enrich, qualify, and engage leads across 17+ channels. You
                define your Ideal Customer Profile, deploy the agents, and they run the pipeline
                end-to-end while you monitor everything in a real-time workspace dashboard.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                Is there a free trial? What&apos;s included?
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                Yes — a 14-day free trial on all paid plans with full feature access, no credit card
                required. You get all 8 AI agents, all 17+ research channels, enrichment and scoring,
                outreach composition, and the complete pipeline workspace. After the trial you can
                subscribe or move to the free Launchpad plan (2 agents, 100 leads/month), and every
                paid plan carries a 30-day money-back guarantee.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                What kind of results can I expect, and how quickly?
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                Typical benchmarks from the customer base: 5-10x more qualified leads discovered per
                week than manual prospecting, 3x higher outreach reply rates from deep
                personalization, and 60% less time spent on research and list building. First
                qualified leads usually appear within 24 hours of pipeline deployment, a fully
                enriched pipeline of 500+ leads in 2-4 weeks, and closed revenue attribution in
                4-8 weeks.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                How do the 8 AI agents work together?
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                Atlas coordinates the workflow: Scout finds prospects matching your ICP across 17+
                channels, Forge enriches their profiles with firmographic and technographic data,
                Sage performs deep company research, Judge scores and qualifies each lead against
                your ICP, Bard crafts personalized outreach, Flow manages pipeline stages and
                follow-ups, and Echo analyzes results and feeds insights back. The result is an
                SDR team that works 24/7 with full visibility for you.
              </p>
            </div>
          </div>
        </div>
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData) }}
      />

      {/* Final CTA Section */}
      <section className="py-20 lg:py-28 border-t border-border/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative rounded-2xl border border-border/30 bg-card/50 p-10 lg:p-16 text-center overflow-hidden">
            {/* Background glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-emerald-500/5 rounded-full blur-[100px]" />

            <div className="relative">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground">
                Ready to Transform Your{' '}
                <span className="text-gradient"> Lead Generation?</span>
              </h2>
              <p className="mt-4 text-lg text-muted-foreground max-w-xl mx-auto">
                Join hundreds of sales teams using autonomous AI agents to fill their pipeline with qualified leads on autopilot.
              </p>
              <div className="mt-8">
                <Button size="lg" asChild className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white font-semibold glow-emerald text-base px-10 h-12">
                  <Link href="/app">
                    Start Free Trial
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
      </div>{/* end landing-content */}
    </MarketingLayout>
  );
}
