import type { MetadataRoute } from "next";

/**
 * robots.txt served at /robots.txt (MetadataRoute convention).
 * Mirrors the security policy: search engines allowed on public pages,
 * AI training crawlers disallowed, private app areas excluded.
 */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://leadreach-311u.zai-ai.site";

export default function robots(): MetadataRoute.Robots {
  const privateAreas = ["/api/", "/portal/", "/onboarding/", "/settings/", "/.well-known/"];

  return {
    rules: [
      {
        userAgent: "Googlebot",
        allow: "/",
        disallow: privateAreas,
      },
      {
        userAgent: "Bingbot",
        allow: "/",
        disallow: privateAreas,
      },
      {
        userAgent: "Twitterbot",
        allow: "/",
      },
      {
        userAgent: "facebookexternalhit",
        allow: "/",
      },
      {
        userAgent: "LinkedInBot",
        allow: "/",
        disallow: privateAreas,
      },
      // AI training crawlers — disallowed per SECURITY_POLICY.md
      { userAgent: "GPTBot", disallow: "/" },
      { userAgent: "ChatGPT-User", disallow: "/" },
      { userAgent: "CCBot", disallow: "/" },
      { userAgent: "Google-Extended", disallow: "/" },
      { userAgent: "Omgilibot", disallow: "/" },
      { userAgent: "FacebookBot", disallow: "/" },
      { userAgent: "Applebot-Extended", disallow: "/" },
      { userAgent: "Bytespider", disallow: "/" },
      { userAgent: "ClaudeBot", disallow: "/" },
      {
        userAgent: "*",
        allow: "/",
        disallow: privateAreas,
        crawlDelay: 1,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
