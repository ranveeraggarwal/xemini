import { afterEach, describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import {
  buildStructuredData,
  DEFAULT_SITE_URL,
  getSiteUrl,
  SEO_FAQ_ITEMS,
  SEO_HOW_TO_STEPS,
} from '@/lib/seo';

describe('SEO utilities and metadata routes', () => {
  const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const originalVercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;

  afterEach(() => {
    if (originalSiteUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SITE_URL;
    } else {
      process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
    }

    if (originalVercelUrl === undefined) {
      delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    } else {
      process.env.VERCEL_PROJECT_PRODUCTION_URL = originalVercelUrl;
    }
  });

  it('resolves site URL from env vars with fallback to production domain', () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    expect(getSiteUrl()).toBe(DEFAULT_SITE_URL);

    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'custom.vercel.app/';
    expect(getSiteUrl()).toBe('https://custom.vercel.app');

    process.env.NEXT_PUBLIC_SITE_URL = 'https://xemini.example.com///';
    expect(getSiteUrl()).toBe('https://xemini.example.com');
  });

  it('builds valid Schema.org JSON-LD graph matching on-page FAQ and HowTo steps', () => {
    const data = buildStructuredData('https://xemini.walran.com/');
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@graph']).toHaveLength(4);

    const types = data['@graph'].map((node) => node['@type']);
    expect(types).toEqual(['WebSite', 'WebApplication', 'HowTo', 'FAQPage']);

    const howTo = data['@graph'][2] as { step: unknown[] };
    expect(howTo.step).toHaveLength(SEO_HOW_TO_STEPS.length);

    const faq = data['@graph'][3] as { mainEntity: unknown[] };
    expect(faq.mainEntity).toHaveLength(SEO_FAQ_ITEMS.length);
  });

  it('generates robots.txt rules allowing / and disallowing /api/', () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const result = robots();
    expect(result.sitemap).toBe(`${DEFAULT_SITE_URL}/sitemap.xml`);
    expect(result.host).toBe(DEFAULT_SITE_URL);

    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    expect(rules[0]?.allow).toBe('/');
    expect(rules[0]?.disallow).toEqual(['/api/']);
  });

  it('generates sitemap.xml with canonical root URL', () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const entries = sitemap();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.url).toBe(`${DEFAULT_SITE_URL}/`);
    expect(entries[0]?.priority).toBe(1);
  });

  it('generates web app manifest with Xemini branding and icons', () => {
    const result = manifest();
    expect(result.short_name).toBe('Xemini');
    expect(result.start_url).toBe('/');
    expect(result.icons?.length).toBeGreaterThanOrEqual(2);
  });
});
