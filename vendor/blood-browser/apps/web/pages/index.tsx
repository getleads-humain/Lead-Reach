import { readFileSync } from 'node:fs';
import type { GetStaticProps, PageConfig } from 'next';
import Head from 'next/head';
import { Comparison } from '@/components/comparison';
import { BrandLinks, ContextBadge, ContextLink } from '@/components/badge';
import { type Panel, Section, Tabs } from '@/components/parts';
import { bench, type Bench } from '@/lib/bench';
import { examples } from '@/lib/examples';
import { highlight } from '@/lib/highlight';
import { docsPage, type Item, support } from '@/lib/repo';
import { site } from '@/lib/site';

// No framework script on this page: public/site.js does the little there is to do.
export const config: PageConfig = { unstable_runtimeJS: false };

interface Props {
  tabs: Panel[]; install: Panel[]; works: Item[]; missing: Item[]; data: Bench | null; drop: string;
  docs: { title: string; text: string; href: string; art: string }[];
  links: { install: string; limits: string; bench: string };
}

export const getStaticProps: GetStaticProps<Props> = async () => {
  const install = [
    { id: 'linux', label: 'Linux and Mac', lang: 'bash', code: `# The finished program, in ~/.local/bin\ncurl -fsSL \\\n  https://raw.githubusercontent.com/context-dot-dev/blood-browser/main/install.sh | sh` },
    { id: 'npx', label: 'npx', lang: 'bash', code: `# Nothing to install, with Node 20 or later\nnpx -y @context-dot-dev/blood-browser html example.com\n\n# As an MCP server for your agent\nnpx -y @context-dot-dev/blood-browser mcp` },
    { id: 'docker', label: 'Docker', lang: 'bash', code: `docker run --rm ghcr.io/context-dot-dev/blood-browser html example.com\n\n# Browser control on port 9222\ndocker run --rm -p 127.0.0.1:9222:9222 -e BLOOD_BROWSER_TOKEN=secret \\\n  ghcr.io/context-dot-dev/blood-browser` },
    { id: 'source', label: 'From source', lang: 'bash', code: `git clone ${site.clone}\ncd blood-browser\n\n# What's missing, and how to get it\n./install.sh doctor\n\n# Build it: 20 GB of memory, 5 to 20 minutes\n./install.sh build` },
  ];
  return {
    props: {
      tabs: await Promise.all(examples().map(async ({ id, label, code, lang }) => ({ id, label, code, html: await highlight(code, lang, 'card') }))),
      install: await Promise.all(install.map(async ({ id, label, code, lang }) => ({ id, label, code, html: await highlight(code, lang, 'window') }))),
      ...support(),
      data: bench(),
      drop: readFileSync('public/art/drop.svg', 'utf8'),
      docs: [
        { title: 'Get started', text: 'Install it, then a first script from the command line, Playwright or Puppeteer.', href: docsPage('install'), art: 'terminal' },
        { title: 'Guides', text: 'Scraping, screenshots, waiting, forms, sessions, proxies and many pages at once.', href: docsPage('guides/scraping'), art: 'route' },
        { title: 'Run it on a server', text: 'Docker, systemd, tokens, limits and metrics.', href: docsPage('server'), art: 'rack' },
      ],
      links: {
        install: docsPage('install'),
        limits: docsPage('about/limitations'),
        bench: docsPage('about/benchmarks'),
      },
    },
  };
};

export default function Home({ tabs, install, works, missing, data, drop, docs, links }: Props) {
  return (
    <>
      <Head>
        <title>{site.title}</title>
        <meta name="description" content={site.description} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta property="og:title" content={site.title} />
        <meta property="og:description" content={site.description} />
        <meta property="og:url" content={`${site.url}/`} />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={`${site.url}/brand/og.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="canonical" href={`${site.url}/`} />
      </Head>
      <a className="skip" href="#main">Skip to the content</a>
      <div role="status" id="said" className="hidden" />
      <header className="nav">
        <div className="col">
          <BrandLinks />
          <nav aria-label="Main">
            <a href="#engine">Engine</a><a href="#support">What works</a><a href="/docs">Docs</a>
          </nav>
          <div className="actions">
            <a className="repo" href={site.repo} target="_blank" rel="noopener" aria-label="GitHub (opens in a new tab)">
              <svg viewBox="0 0 16 16" width={18} height={18} aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z" /></svg>
              <span>GitHub</span>
            </a>
            <button type="button" className="theme" data-theme aria-label="Switch between light and dark"><i /></button>
            <a className="pill small" href="#install">Install</a>
          </div>
        </div>
      </header>
      <main id="main">
        <div className="hero">
          <div className="col">
            <p className="eyebrow">Blood Browser by <ContextLink /></p>
            <h1>A browser written<br /> from scratch <em className="keep">in Blood</em></h1>
            <p className="lead">A whole browser in one 26 MB file, built for scraping and automation. It works with Playwright, Puppeteer and Selenium. No Chromium inside.</p>
            <p className="buttons"><a className="pill" href="#install">Install it</a><a className="pill line" href="/docs">Read the docs</a></p>
            <div className="panel">
              <div className="work"><Tabs name="example" label="Examples" panels={tabs} /></div>
            </div>
          </div>
        </div>

        <Section id="engine" title="The whole engine" accent="is ours."
          lead="HTML, CSS, layout, text, painting and JavaScript are written in Blood. No other browser is linked, embedded or started.">
          <div className="cards two">
            <article className="card">
              <h3>It loads the page</h3>
              <p>Scripts run, styles apply, fonts and pictures arrive. It waits for a selector, a function or a quiet network.</p>
              <div className="art"><img src="/art/window.svg" alt="A browser window drawn in dots, its page turning from hollow to solid" width={882} height={574} /></div>
            </article>
            <article className="card">
              <h3>You take what you need</h3>
              <p>A picture, Markdown, HTML, text, links, tables, a PDF, or JSON in the shape you ask for.</p>
              <div className="art"><img src="/art/outputs.svg" alt="One page drawn in dots, with arrows to a picture, Markdown and data" width={882} height={574} /></div>
            </article>
          </div>
          <div className="cards three">
            <article className="card"><h3>Pages hold no authority</h3><p>Blood makes a function name the host services it uses. The engine names none, so the compiler checks that page code can’t open a file or a socket.</p></article>
            <article className="card"><h3>One page, one process</h3><p>A page that crashes, hangs or eats memory ends its own process, never the service.</p></article>
            <article className="card"><h3>Command line or service</h3><p>Run one command on your machine, or keep a server going and send it requests over HTTP.</p></article>
          </div>
        </Section>

        <Section id="install" title="Install it" accent="in one line."
          lead="One finished program for Linux (x64 and Arm) and for Macs with Apple silicon, checked against its SHA-256."
          aside={<a className="pill line" href={links.install}>Install guide</a>}>
          <div className="fieldwrap"><div className="field">
            <div className="window"><Tabs name="install" label="Ways to install" panels={install}
              foot={<p className="foot"><span>Then try</span> <code>blood-browser html example.com</code></p>} /></div></div>
          </div>
        </Section>

        <Comparison data={data} href={links.bench} />

        <Section id="support" title="What works," accent="and what doesn’t yet."
          lead="Blood Browser is young. These lists come from the project’s own records, and the docs say more about each."
          aside={<a className="pill line" href={links.limits}>Known limits</a>}>
          <div className="cards two">
            <article className="card list"><h3>Works</h3><ul className="solid">{works.map((i) => <li key={i.name}><b>{i.name}</b> {i.text}</li>)}</ul></article>
            <article className="card list"><h3>Not yet</h3><ul className="hollow">{missing.map((i) => <li key={i.name}><b>{i.name}</b> {i.text}</li>)}</ul></article>
          </div>
        </Section>

        <Section id="docs" title="Everything else" accent="is in the docs." aside={<a className="pill line" href="/docs">Open the docs</a>}>
          <div className="posts">
            {docs.map((d) => (
              <a key={d.title} className="post" href={d.href}>
                <img src={`/art/${d.art}.svg`} alt="" width={742} height={490} />
                <h3>{d.title}</h3><p>{d.text}</p>
              </a>
            ))}
          </div>
        </Section>

        <section className="close" aria-labelledby="close-title">
          <div className="col">
            <div>
              <h2 id="close-title">Point it at a page.</h2>
              <p className="lead">Install it, then grab your first page’s HTML.</p>
              <p className="buttons"><a className="pill onblood" href="#install">Install it</a><a className="pill onblood line" href="/docs">Read the docs</a></p>
            </div>
            <div className="fill" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drop }} />
          </div>
        </section>
      </main>
      <footer className="footer">
        <div className="col">
          <div className="about">
            <ContextLink className="logo"><img src="/brand/context-dev-logo-red-white.svg" alt="Context.dev" width={137} height={24} /></ContextLink>
            <p>Blood Browser is a <ContextLink /> project.<br />The engine, the command line and the service are all written in Blood.</p>
          </div>
          <nav aria-label="Footer">
            <div><h3>Browser</h3><a href="#engine">Engine</a><a href="#install">Install</a><a href="#support">What works</a></div>
            <div><h3>Docs</h3><a href="/docs">Documentation</a><a href={links.install}>Install guide</a><a href={links.limits}>Known limits</a></div>
            <div><h3>For agents</h3><a href="/llms.txt">llms.txt</a><a href="/llms-full.txt">Every page as text</a></div>
            <div><h3>Project</h3><a href={site.repo}>Repository</a><a href={site.context} target="_blank" rel="noopener">Context.dev</a></div>
          </nav>
        </div>
        <p className="word" aria-hidden="true">
          <img src="/art/word-blood.svg" alt="" width={1008} height={308} /><img src="/art/word-browser.svg" alt="" width={1428} height={308} />
        </p>
      </footer>
      <ContextBadge />
    </>
  );
}
