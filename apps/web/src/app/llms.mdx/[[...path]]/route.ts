import { source } from '@/lib/docs/source'

/** One docs page as plain Markdown (/docs/<page>.md rewrites here), for AI readers and the llms.txt index. */
export async function GET(_req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params
  const page = source.getPage(path)
  if (!page) return new Response('Not found', { status: 404 })
  const body = `# ${page.data.title}\n\n${page.data.description ?? ''}\n\n${await page.data.getText('processed')}`
  return new Response(body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
}

export function generateStaticParams() {
  return source.generateParams().map((p) => ({ path: p.slug }))
}
