import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { ServiceWorkerRegistrar } from '@/components/ServiceWorkerRegistrar';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-next-display',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-next-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-next-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#F6F5F1',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  applicationName: 'Xemini',
  title: 'Xemini — Public Gemini Chat to Social Carousel Studio',
  description:
    'Turn any public Google Gemini share link into crisp, high-DPI social carousel cards for X and Threads—with auto-pagination, switchable themes, thinking summaries, and zero-login sharing.',
  keywords: [
    'Gemini',
    'Gemini share',
    'X carousel',
    'Threads carousel',
    'AI conversation screenshot',
    'social media cards',
  ],
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Xemini',
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    title: 'Xemini — Public Gemini Chat to Social Carousel Studio',
    description:
      'Convert public Gemini share links into crisp, export-ready carousels for X and Threads.',
    type: 'website',
    siteName: 'Xemini',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Xemini — Public Gemini Chat to Social Carousel Studio',
    description:
      'Convert public Gemini share links into crisp, export-ready carousels for X and Threads.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        {children}
        <ServiceWorkerRegistrar />
        <Analytics />
      </body>
    </html>
  );
}
