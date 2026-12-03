import { StudioShell } from '@/components/StudioShell';
import { extractCandidateUrl } from '@/lib/gemini/url';
import { buildStructuredData, getSiteUrl } from '@/lib/seo';

export interface HomePageProps {
  searchParams: Promise<{
    url?: string | string[];
    text?: string | string[];
    title?: string | string[];
  }>;
}

function firstParam(value?: string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolved = await searchParams;
  const rawUrl = firstParam(resolved?.url);
  const rawText = firstParam(resolved?.text);
  const rawTitle = firstParam(resolved?.title);

  const initialUrl =
    rawUrl ||
    (rawText ? (extractCandidateUrl(rawText) ?? undefined) : undefined) ||
    (rawTitle ? (extractCandidateUrl(rawTitle) ?? undefined) : undefined);

  const structuredData = buildStructuredData(getSiteUrl());

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <StudioShell initialUrl={initialUrl} />
    </>
  );
}
