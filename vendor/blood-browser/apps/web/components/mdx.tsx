import { Step, Steps } from 'fumadocs-ui/components/steps';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import defaults from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import type { ComponentProps, ComponentType } from 'react';
import { site } from '@/lib/site';

/** Code in a sentence. Browsers break lines after a hyphen, which would cut `--no-llm` in two. */
function Code({ children, ...props }: ComponentProps<'code'>) {
  if (typeof children !== 'string') return <code {...props}>{children}</code>;
  const words = children.split(/( +)/);
  return <code {...props}>{words.map((w, i) => (w.includes('-') && w.length <= 30 ? <span key={i} className="whole">{w}</span> : w))}</code>;
}

/** What pages in content/docs can use without importing anything. */
export function getMDXComponents(components?: MDXComponents) {
  const Link = (components?.a ?? defaults.a) as ComponentType<ComponentProps<'a'>>;
  // Fumadocs opens other sites in a new tab. Links to Context.dev also say where the visit came from, so the short link can count it.
  const a = (props: ComponentProps<'a'>) => <Link {...props} {...(props.href === site.context ? { rel: 'noopener' } : {})} />;
  return { ...defaults, code: Code, Step, Steps, Tab, Tabs, ...components, a } satisfies MDXComponents;
}

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
