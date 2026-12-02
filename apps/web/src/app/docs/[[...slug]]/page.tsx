import { Step, Steps } from 'fumadocs-ui/components/steps'
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/notebook/page'
import defaultMdxComponents from 'fumadocs-ui/mdx'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArchitectureDiagram, Flow, TwoKeysDiagram } from '@/components/docs/diagrams'
import { DocsHome } from '@/components/docs/docs-home'
import { AndroidDownload, Clip, ExtensionDownload, Shot, Shots } from '@/components/docs/shot'
import { source } from '@/lib/docs/source'

const components = {
  AndroidDownload,
  ...defaultMdxComponents,
  ArchitectureDiagram,
  Clip,
  ExtensionDownload,
  Flow,
  Shot,
  Shots,
  Step,
  Steps,
  TwoKeysDiagram,
}

export default async function DocsRoute(props: { params: Promise<{ slug?: string[] }> }) {
  const params = await props.params
  const page = source.getPage(params.slug)
  if (!page) notFound()
  // The front page is designed, not prose (the prose in index.mdx still feeds /llms.txt and /docs.md).
  if (!params.slug?.length) {
    return (
      <DocsPage full toc={[]} footer={{ enabled: false }}>
        <DocsHome />
      </DocsPage>
    )
  }
  const MDX = page.data.body
  return (
    <DocsPage toc={page.data.toc} full={page.data.full} breadcrumb={{ includeRoot: true }}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX components={components} />
      </DocsBody>
    </DocsPage>
  )
}

export async function generateStaticParams() {
  return source.generateParams()
}

export async function generateMetadata(props: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const params = await props.params
  const page = source.getPage(params.slug)
  if (!page) notFound()
  return {
    title: page.slugs.length ? `${page.data.title} (docs)` : 'Docs',
    description: page.data.description,
  }
}
