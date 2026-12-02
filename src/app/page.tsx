import { StudioShell } from '@/components/StudioShell';

export interface HomePageProps {
  searchParams: Promise<{ url?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolved = await searchParams;
  const rawUrl = resolved?.url;
  const initialUrl = Array.isArray(rawUrl) ? rawUrl[0] : rawUrl;
  return <StudioShell initialUrl={initialUrl} />;
}
