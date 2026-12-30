import { DocsLayout } from 'fumadocs-ui/layouts/notebook';
import { ContextBadge } from '@/components/badge';
import { DocsBrand } from '@/components/docs-brand';
import { Provider } from '@/components/provider';
import { site } from '@/lib/site';
import { source } from '@/lib/source';
import './docs.css';

export default function Layout({ children }: LayoutProps<'/docs'>) {
  return (
    <Provider>
      <DocsLayout
        tree={source.getPageTree()}
        nav={{ mode: 'top' }}
        githubUrl={site.repo}
        slots={{ navTitle: DocsBrand }}
        sidebar={{ collapsible: false, defaultOpenLevel: 0 }}
      >
        {children}
      </DocsLayout>
      <ContextBadge />
    </Provider>
  );
}
