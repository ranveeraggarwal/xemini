import { StudioShell } from '@/components/StudioShell';
import { buildStructuredData, getSiteUrl } from '@/lib/seo';

export interface HomePageProps {
  searchParams: Promise<{ url?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolved = await searchParams;
  const rawUrl = resolved?.url;
  const initialUrl = Array.isArray(rawUrl) ? rawUrl[0] : rawUrl;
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
