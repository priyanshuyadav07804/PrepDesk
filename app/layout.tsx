import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import { ThemeProvider } from '@/components/ThemeProvider';
import { WorkspaceProvider } from '@/components/WorkspaceContext';
import { AppChrome } from '@/components/AppChrome';
import { CursorGlow } from '@/components/CursorGlow';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

function getMetadataBase(): URL | undefined {
  const raw = process.env.APP_URL?.trim();
  if (!raw || raw === 'MY_APP_URL') return undefined;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: 'PrepDesk — Quiz & Test Preparation',
  description:
    'Manage topic-wise and subtopic-wise questions with images and rich solutions, run timed tests, review explanations, and analyze performance over time.',
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: 'PrepDesk — Quiz & Test Preparation',
    description:
      'Manage topic-wise and subtopic-wise questions with images and rich solutions, run timed tests, review explanations, and analyze performance over time.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PrepDesk — Quiz & Test Preparation',
    description:
      'Manage topic-wise and subtopic-wise questions with images and rich solutions, run timed tests, review explanations, and analyze performance over time.',
  },
};

const themeInitScript = `
  try {
    const saved = localStorage.getItem('prepdesk-theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased overflow-x-hidden" suppressHydrationWarning>
        <ThemeProvider>
          <WorkspaceProvider>
            <AppChrome>{children}</AppChrome>
          </WorkspaceProvider>
        </ThemeProvider>
        <CursorGlow />
      </body>
    </html>
  );
}
