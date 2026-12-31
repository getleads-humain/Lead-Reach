import type { MetadataRoute } from "next";
import { BLOG_POSTS_META } from "@/lib/blog-metadata";
import { COURSE_META } from "@/lib/learn/course-meta";
import { AGENT_DETAILS_FULL } from "@/lib/agent-details";

/**
 * XML sitemap served at /sitemap.xml (MetadataRoute convention).
 * Covers the public marketing surface: static pages, the blog, the LeadReach
 * AI University courses and the agent showcase detail pages.
 */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://leadreach-311u.zai-ai.site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  // Public marketing pages
  const staticRoutes = [
    "",
    "/about",
    "/agentic-framework",
    "/agent",
    "/ai-hub",
    "/api-docs",
    "/blog",
    "/careers",
    "/contact",
    "/cookie-policy",
    "/culture",
    "/docs",
    "/email-ops",
    "/faq",
    "/learn",
    "/press",
    "/pricing",
    "/privacy",
    "/support",
    "/terms",
  ].map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency: (path === "" ? "daily" : "weekly") as "daily" | "weekly",
    priority: path === "" ? 1 : 0.7,
  }));

  // Blog posts
  const blogRoutes = BLOG_POSTS_META.map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}`,
    lastModified: post.date ? new Date(post.date) : now,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  // LeadReach AI University courses
  const learnRoutes = COURSE_META.map((course) => ({
    url: `${SITE_URL}/learn/${course.slug}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  // Agent showcase detail pages
  const agentRoutes = Object.keys(AGENT_DETAILS_FULL).map((slug) => ({
    url: `${SITE_URL}/agent/${slug}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [...staticRoutes, ...blogRoutes, ...learnRoutes, ...agentRoutes];
}
