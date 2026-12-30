import { site } from '@/lib/site';
import { docsLlms } from '@/lib/source';

export const revalidate = false;

export async function GET() {
  const index = await (await docsLlms.serve('/llms.txt'))!.text();
  return new Response(index.replace(/^# .*\n/, `# ${site.title}\n\n> ${site.description}\n`));
}
