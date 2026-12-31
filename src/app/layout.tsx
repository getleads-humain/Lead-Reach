import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/components/auth/auth-provider";
import { AgentInfrastructureInit } from "@/components/agent-infrastructure-init";
import { ThemeProvider } from "next-themes";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://leadreach-311u.zai-ai.site";

const PAGE_TITLE = "AI Sales Agents That Book Meetings 24/7 | LeadReach AI";
const PAGE_DESCRIPTION =
  "Autonomous AI sales agents that discover, enrich, qualify and engage leads across 17+ channels — 24/7. Start your free trial and wake up to booked meetings.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: PAGE_TITLE,
    template: "%s | LeadReach AI",
  },
  description: PAGE_DESCRIPTION,
  keywords: [
    "AI sales agents",
    "AI agents",
    "agentic lead generation",
    "lead generation platform",
    "AI setter",
    "B2B sales automation",
    "Sales Intelligence",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "LeadReach AI",
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/logo.png",
        width: 512,
        height: 512,
        alt: "LeadReach AI — agentic lead generation platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    images: ["/logo.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/logo.png",
  },
};

// ── Structured data (Schema.org JSON-LD) ─────────────────────────────
// Organization + WebSite entities for the homepage, per Google's
// structured data guidelines. Kept in the root layout so every marketing
// page shares the same authoritative entity graph.
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "LeadReach AI",
      url: SITE_URL,
      logo: `${SITE_URL}/logo.png`,
      description:
        "Agentic lead generation platform: autonomous AI sales agents that discover, enrich, qualify and engage B2B leads.",
      sameAs: [
        "https://github.com/getleads-humain/Lead-Reach",
        "https://www.linkedin.com/showcase/lead-reach-ai-corp/",
        "https://orcid.org/0009-0000-3925-4823",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "LeadReach AI",
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-emerald-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-emerald-950 focus:shadow-lg"
        >
          Skip to main content
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <AuthProvider>
            <AgentInfrastructureInit />
            {children}
          </AuthProvider>
          <Toaster />
          <SonnerToaster position="top-right" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
