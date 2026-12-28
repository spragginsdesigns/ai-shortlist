import type { Metadata, Viewport } from 'next';
import { Familjen_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const face = Familjen_Grotesk({ subsets: ['latin'], variable: '--face' });
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : 'http://localhost:3000'),
  title: { default: 'AI Shortlist: does AI recommend you?', template: '%s | AI Shortlist' },
  description: 'See whether ChatGPT, Claude and Perplexity recommend your product, who they pick instead, and every answer behind the numbers.',
};
export const viewport: Viewport = { themeColor: '#ffc62e' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={face.variable}>
      <body>
        <header className="bar">
          <a href="/" className="wordmark">AI Shortlist</a>
          <a href="https://github.com/spragginsdesigns/ai-shortlist">Source code</a>
        </header>
        {children}
        <footer className="foot">
          <p>Built by <a href="https://spragginsdesigns.xyz">Austin Spraggins</a>. Not affiliated with OpenAI, Anthropic or Perplexity.</p>
        </footer>
      </body>
    </html>
  );
}
