import Link from "next/link";
import { Zap, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Branded 404 page — rendered with a real HTTP 404 status for any URL that
 * does not match a route (fixes "soft 404": unknown URLs previously fell
 * through to a login redirect chain and ended in a 200).
 */
export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="text-center max-w-lg mx-auto py-24">
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="rounded-lg bg-emerald-500/10 p-1.5">
            <Zap className="h-4 w-4 text-emerald-400" />
          </div>
          <span className="text-sm font-bold text-foreground">
            LeadReach <span className="text-gradient">AI</span>
          </span>
        </div>

        <p className="text-6xl sm:text-7xl font-bold text-gradient mb-4">404</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-4">
          This page doesn&apos;t exist
        </h1>
        <p className="text-muted-foreground leading-relaxed mb-8">
          The page you&apos;re looking for was moved, renamed, or never existed.
          Our AI agents searched everywhere — it&apos;s simply not here.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/">
            <Button
              size="lg"
              className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 dark:text-white font-semibold glow-emerald"
            >
              Back to Home
            </Button>
          </Link>
          <Link href="/app">
            <Button size="lg" variant="outline" className="border-border/50">
              Open the App
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
