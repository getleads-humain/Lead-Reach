/**
 * LeadReach — Supabase Middleware Client
 * ========================================
 * Creates a Supabase server client for use in Next.js middleware.
 * This is the critical piece that refreshes auth sessions on every request,
 * keeping cookies fresh without requiring a page reload.
 *
 * References the JWKS endpoint dynamically for JWT verification:
 * https://ssaskkftdpidfwvpgdwl.supabase.co/auth/v1/.well-known/jwks.json
 */

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function updateSession(request: NextRequest) {
  // Gracefully handle missing Supabase env vars (e.g., during first setup)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('[LeadReach] Supabase env vars missing — skipping auth middleware');
    return NextResponse.next({ request });
  }

  // Accumulate all cookies across multiple setAll calls instead of
  // creating a new NextResponse each time (which discards previous cookies).
  // This fixes session refresh failures when Supabase calls setAll more than once.
  const allCookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }> = [];

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          // Set cookies on the request object so subsequent getUser() sees them
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          // Accumulate cookies instead of replacing the response
          cookiesToSet.forEach(({ name, value, options }) => {
            allCookiesToSet.push({ name, value, options: options as Record<string, unknown> });
          });
        },
      },
    }
  );

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Build response AFTER getUser() so all cookies from session refresh are included
  let supabaseResponse = NextResponse.next({ request });

  // Apply ALL accumulated cookies to the response in one pass
  for (const { name, value, options } of allCookiesToSet) {
    supabaseResponse.cookies.set(name, value, options);
  }

  // ─── Route Protection ─────────────────────────────────────────────────
  // Define which routes require authentication
  const { pathname } = request.nextUrl;

  // Public routes that don't require authentication
  const publicRoutes = [
    '/',           // Landing page
    '/login',
    '/signup',
    '/reset-password',
    '/auth/callback',
    '/about',
    '/culture',            // Company culture page
    '/agentic-framework',  // Full agentic system framework page
    '/agent',              // Agent showcase page
    '/agent/',             // Agent detail pages (e.g., /agent/orchestrator)
    '/api-docs',           // API documentation page
    '/blog',
    '/careers',
    '/contact',
    '/cookie-policy',
    '/docs',
    '/faq',
    '/press',
    '/pricing',
    '/privacy',
    '/support',
    '/terms',
    '/health',             // Health check endpoint
    '/knowledge',          // Knowledge base admin UI (preview-accessible)
    '/email-ops',          // Email Ops Console — has its own founder-only gate
    '/email-ops/login',    // Founder login for the agentic email workspace
    '/learn',              // LeadReach AI University — free Hugging Face courses, public by design
  ];

  // API routes that should be accessible without auth
  const publicApiRoutes = [
    '/api/auth',
    '/api/email-ops/',    // Email Ops Console APIs (founder session checked internally)
    '/api/admin/fix-security',
    '/api/health',                      // API health check
    '/api/prospect-discovery/',   // All prospect discovery endpoints (search, chat, stream, health, convert, deep-analyze, sessions)
    '/api/ai-assistant/chat',           // AI chat endpoint
    '/api/ai-assistant/deep-research',  // AI deep research endpoint
    '/api/ai-assistant/smart-chat',     // AI smart chat endpoint
    '/api/ai-assistant/save',           // AI save results endpoint
    '/api/ai',                          // Main AI route (used by "Ask AI" in top bar)
    '/api/identity',                    // Identity profile save/load
    '/api/vellum/',                     // All Vellum Core API endpoints (chat, memory, skills, pipeline, health, etc.)
    // AI-powered tool endpoints (added to enable platform-wide AI activation)
    '/api/analytics/insights',          // AI dashboard insights
    '/api/campaigns/',                  // Campaign CRUD + AI brief (AI brief requires valid campaignId in body)
    '/api/leads/',                      // Lead CRUD + AI score (AI score requires valid leadId in path)
    '/api/setters/ai-reply',            // AI setter conversation reply
    '/api/bookings/ai-suggest',         // AI booking suggestions
    '/api/messaging/ai-compose',        // AI message composer
    '/api/outreach/ai-compose',         // AI outreach composer
    '/api/reports/ai-generate',         // AI report generator
    '/api/knowledge/',                  // Knowledge base API (stats, list, search, doc, gap-report — preview-accessible)
    '/api/workforce',                   // Workforce agents API (list, health, agent detail, chat, tasks, sessions, documents)
    '/api/tokens',                      // Platform token registry (list, create, scan, update)
    '/api/atomicmail/',                 // Per-agent Atomic Mail inboxes (status open; provision/send/inbox enforce their own Bearer key inside the handler)
    // Machine-to-machine lifecycle endpoints — they enforce their own Bearer
    // key (LIFECYCLE_INGEST_KEY / CRON_SECRET) inside the route handler.
    '/api/lifecycle/product-events',    // Product usage ingestion (Activate) — Bearer key required cross-origin
    '/api/lifecycle/cron',              // Lifecycle scheduled jobs — Bearer key / ?secret= required cross-origin
  ];

  // Static assets and Next.js internals
  const isStaticOrInternal =
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/logo') ||
    pathname.includes('.') && !pathname.startsWith('/api');

  // Check if the current route is public
  const isPublicRoute = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
  const isPublicApiRoute = publicApiRoutes.some(
    (route) => pathname.startsWith(route)
  );

  // If it's a static asset or internal route, skip auth check
  if (isStaticOrInternal) {
    return supabaseResponse;
  }

  // If user is NOT signed in and the route is protected, redirect to login
  if (!user && !isPublicRoute && !isPublicApiRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    // Store the intended destination so we can redirect after login
    url.searchParams.set('redirect', pathname);
    // Apply session cookies to the redirect response too
    const redirectResponse = NextResponse.redirect(url);
    for (const { name, value, options } of allCookiesToSet) {
      redirectResponse.cookies.set(name, value, options);
    }
    return redirectResponse;
  }

  // If user IS signed in and trying to access login/signup, redirect to portal
  if (user && (pathname === '/login' || pathname === '/signup')) {
    // Check for redirect loop: if redirect param points to login/signup, break the loop
    const redirectParam = request.nextUrl.searchParams.get('redirect');
    const targetPath = redirectParam && !['/login', '/signup'].includes(redirectParam)
      ? redirectParam
      : '/app';
    const url = request.nextUrl.clone();
    url.pathname = targetPath;
    url.searchParams.delete('redirect');
    // Apply session cookies to the redirect response too
    const redirectResponse = NextResponse.redirect(url);
    for (const { name, value, options } of allCookiesToSet) {
      redirectResponse.cookies.set(name, value, options);
    }
    return redirectResponse;
  }

  return supabaseResponse;
}
