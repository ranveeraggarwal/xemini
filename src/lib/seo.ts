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

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export const SEO_FAQ_ITEMS: SeoFaqItem[] = [
  {
    question:
      'How do I turn a Google Gemini chat into screenshots or carousel slides?',
    answer:
      'In Google Gemini, click Share on any conversation to create a public link (share.gemini.google/... or gemini.google.com/share/...). Paste that URL into Xemini and click Generate Slides. Xemini automatically formats each turn into clean, feed-ready PNG cards you can customize and download or copy in one click.',
  },
  {
    question: 'Which Google Gemini share links are supported?',
    answer:
      'Xemini supports both short public share links (https://share.gemini.google/...) and canonical links (https://gemini.google.com/share/...). You can even paste a sentence containing a Gemini share link and Xemini will extract the URL automatically.',
  },
  {
    question: 'Do I need to sign in or connect my Google account?',
    answer:
      'No. Xemini works with zero login and zero browser extensions. As long as your Gemini conversation has a public share link, you can paste it and export high-resolution PNG slides immediately.',
  },
  {
    question: 'What social media aspect ratios and resolutions are supported?',
    answer:
      'Xemini supports 1:1 Square (1080×1080) for X, Threads, and Instagram, 4:5 Portrait (1080×1350) for high-visibility feed carousels, 16:9 Landscape (1600×900) for wide X posts and blogs, and Auto height for full-turn captures. Exports render at 2x or 3x Retina pixel density.',
  },
  {
    question:
      'Can I customize themes, edit text, or include Gemini Thinking summaries?',
    answer:
      'Yes. Switch between 4 built-in themes (Gemini Light, Gemini Dark, Editorial Paper, and Midnight Studio), cherry-pick specific turns, edit prompt or response text inline, toggle Gemini’s internal Thinking summary, and add your own @handle watermark.',
  },
  {
    question: 'Does Xemini store my Gemini conversations?',
    answer:
      'No. Xemini fetches your public Gemini share link on demand to parse the turns for your browser session and renders all PNG exports locally on your device. Conversations are not saved to a database.',
  },
];

export const SEO_HOW_TO_STEPS = [
  {
    step: '1',
    title: 'Copy a public Gemini share link',
    description:
      'Open any chat in Google Gemini, choose Share & export → Share, and copy the public share.gemini.google or gemini.google.com/share URL.',
  },
  {
    step: '2',
    title: 'Customize slides, theme, and aspect ratio',
    description:
      'Paste the link above. Pick 1:1, 4:5, 16:9, or Auto sizing, switch between 4 light and dark themes, cherry-pick turns, or toggle Gemini’s Thinking summary.',
  },
  {
    step: '3',
    title: 'Export crisp PNGs and post to X or Threads',
    description:
      'Copy any slide straight to your clipboard, download every card as a single .zip archive at 2x or 3x DPI, or share directly via mobile Share Sheet.',
  },
] as const;

export const SEO_FEATURES = [
  {
    title: 'Zero-login Gemini link parser',
    description:
      'Works directly from any public share.gemini.google or gemini.google.com/share URL—no account, API key, or Chrome extension required.',
  },
  {
    title: '4 switchable light & dark themes',
    description:
      'Export in authentic Gemini Light, Obsidian Gemini Dark, warm Editorial Paper, or Midnight Studio with crisp typography and syntax-clean code blocks.',
  },
  {
    title: 'Smart social carousel pagination',
    description:
      'Automatically splits long AI responses across balanced 1:1 (1080×1080), 4:5 (1080×1350), 16:9 (1600×900), or Auto-height slides.',
  },
  {
    title: 'Per-turn curation & Thinking summaries',
    description:
      'Cherry-pick the best prompts and replies, edit text inline, reveal Gemini’s internal Thinking block, and stamp an optional @handle watermark.',
  },
  {
    title: '2x & 3x Retina PNG and ZIP export',
    description:
      'One-click Copy PNG to clipboard, download individual slides, or grab the entire carousel as a ready-to-upload .zip bundle.',
  },
  {
    title: 'Fast X, Threads & mobile sharing',
    description:
      'Jump straight into X (Twitter) or Threads with pre-filled captions, or attach multi-slide images natively on iOS and Android.',
  },
] as const;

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
        '@type': 'HowTo',
        '@id': `${normalizedUrl}/#howto`,
        name: 'How to turn a Google Gemini chat into social media carousel images',
        description:
          'Convert any public Google Gemini conversation link into crisp PNG slides for X, Threads, or Instagram in three steps.',
        totalTime: 'PT1M',
        step: SEO_HOW_TO_STEPS.map((item) => ({
          '@type': 'HowToStep',
          position: Number(item.step),
          name: item.title,
          text: item.description,
        })),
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
