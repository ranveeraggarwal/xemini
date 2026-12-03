export const DEFAULT_SITE_URL = 'https://xemini.walran.com';

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    const withProtocol = /^https?:\/\//i.test(vercelProd)
      ? vercelProd
      : `https://${vercelProd}`;
    return withProtocol.replace(/\/+$/, '');
  }

  return DEFAULT_SITE_URL;
}

export const SITE_NAME = 'Xemini';
export const SITE_TAGLINE = 'Gemini Chat to Social Carousel Studio';
export const SITE_TITLE =
  'Xemini — Gemini Chat to Social Carousel & Screenshot Generator';
export const SITE_DESCRIPTION =
  'Turn any public Google Gemini share link into crisp 1080px PNG screenshots and carousel slides for X, Threads, and Instagram. Free, instant, zero login.';

export const SITE_KEYWORDS: string[] = [
  'Xemini',
  'Gemini chat screenshot',
  'Google Gemini screenshot generator',
  'Gemini chat to image',
  'Gemini chat to carousel',
  'share Gemini chat on X',
  'share Gemini chat on Twitter',
  'share Gemini chat on Threads',
  'share Gemini conversation on Instagram',
  'export Gemini chat as PNG',
  'convert Gemini share link to image',
  'share.gemini.google to PNG',
  'gemini.google.com/share screenshot',
  'AI conversation screenshot tool',
  'AI chat to social media slides',
  'Gemini dark mode screenshot',
  'Gemini thinking summary screenshot',
  'Gemini carousel maker',
  'free Gemini screenshot tool',
  'save Gemini chat as images',
];

export const SEO_HIGHLIGHTS = [
  'Zero login',
  '1:1 · 4:5 · 16:9 · Auto',
  '4 light & dark themes',
  'Thinking summaries',
  '2x/3x PNG & ZIP',
] as const;

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export const SEO_FAQ_ITEMS: SeoFaqItem[] = [
  {
    question: 'Which Gemini links work?',
    answer:
      'Any public share.gemini.google or gemini.google.com/share link—no Google sign-in or extension needed.',
  },
  {
    question: 'What sizes and formats can I export?',
    answer:
      '1:1 (1080×1080), 4:5 (1080×1350), 16:9 (1600×900), and Auto-height PNGs at 2x or 3x DPI—copy single slides or download all as a .zip for X, Threads, and Instagram.',
  },
  {
    question: 'Can I customize themes or include Thinking summaries?',
    answer:
      'Yes—switch between 4 themes (Gemini Light, Gemini Dark, Editorial Paper, Midnight Studio), cherry-pick or edit turns, toggle Thinking summaries, and add an @handle watermark.',
  },
  {
    question: 'Are my conversations stored?',
    answer:
      'No. Public links are parsed on demand and all PNG exports render locally in your browser.',
  },
];

export function buildStructuredData(siteUrl: string) {
  const normalizedUrl = siteUrl.replace(/\/+$/, '');
  const ogImageUrl = `${normalizedUrl}/opengraph-image`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${normalizedUrl}/#website`,
        url: normalizedUrl,
        name: SITE_NAME,
        alternateName: [
          'Xemini Studio',
          'Gemini Chat to Carousel',
          'Gemini Screenshot Generator',
        ],
        description: SITE_DESCRIPTION,
        inLanguage: 'en-US',
      },
      {
        '@type': 'WebApplication',
        '@id': `${normalizedUrl}/#app`,
        name: SITE_NAME,
        alternateName: SITE_TAGLINE,
        url: normalizedUrl,
        description: SITE_DESCRIPTION,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any (Web Browser)',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        inLanguage: 'en-US',
        image: ogImageUrl,
        screenshot: ogImageUrl,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        featureList: [
          'Convert public Google Gemini share links (share.gemini.google and gemini.google.com/share) into PNG images',
          'Automatic multi-slide carousel pagination for X (Twitter), Threads, Instagram, and LinkedIn',
          '4 switchable themes: Gemini Light, Gemini Dark, Editorial Paper, and Midnight Studio',
          'Multiple aspect ratios: 1:1 (1080x1080), 4:5 (1080x1350), 16:9 (1600x900), and Auto height',
          'Optional Gemini Thinking summary display, inline text editing, turn curation, and @handle watermark',
          '2x and 3x Retina PNG export, one-click Copy PNG, Download All ZIP, and native mobile Share Sheet',
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${normalizedUrl}/#faq`,
        mainEntity: SEO_FAQ_ITEMS.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };
}
