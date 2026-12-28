import type { Answer, Engine, Outcome } from './types.ts';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-word match, so "Linear" is not found inside "nonlinear". */
export function mentions(text: string, name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const pattern = escape(trimmed).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

export function mentionsBrand(text: string, brand: string, domain: string): boolean {
  return mentions(text, brand) || mentions(text, domain);
}

/** Drops anything the extraction step named that the answer never said. */
export function keepSpoken(picks: string[], text: string): string[] {
  const seen = new Set<string>();
  return picks.filter((pick) => {
    const key = pick.trim().toLowerCase();
    if (!key || seen.has(key) || !mentions(text, pick)) return false;
    seen.add(key);
    return true;
  });
}

export function outcomeOf(text: string, picks: string[], brand: string, domain: string): Outcome {
  if (picks[0] && mentionsBrand(picks[0], brand, domain)) return 'top';
  return mentionsBrand(text, brand, domain) ? 'mentioned' : 'absent';
}

export interface Score {
  counted: number;
  mentioned: number;
  top: number;
}

export function score(answers: Answer[], engine?: Engine): Score {
  const counted = answers.filter((a) => a.outcome !== 'failed' && (!engine || a.engine === engine));
  return {
    counted: counted.length,
    mentioned: counted.filter((a) => a.outcome !== 'absent').length,
    top: counted.filter((a) => a.outcome === 'top').length,
  };
}

export interface Rival {
  name: string;
  answers: number;
  top: number;
}

export function rivals(answers: Answer[], brand: string, domain: string): Rival[] {
  const found = new Map<string, Rival>();
  for (const answer of answers) {
    answer.picks.forEach((pick, rank) => {
      if (mentionsBrand(pick, brand, domain)) return;
      const key = pick.trim().toLowerCase();
      const rival = found.get(key) ?? { name: pick.trim(), answers: 0, top: 0 };
      rival.answers += 1;
      if (rank === 0) rival.top += 1;
      found.set(key, rival);
    });
  }
  return [...found.values()].sort((a, b) => b.answers - a.answers || b.top - a.top);
}

export interface CitedPage {
  url: string;
  title: string;
  host: string;
  answers: number;
}

export function citedPages(answers: Answer[]): CitedPage[] {
  const found = new Map<string, CitedPage>();
  for (const answer of answers) {
    const inThisAnswer = new Set<string>();
    for (const source of answer.sources) {
      let url: URL;
      try {
        url = new URL(source.url);
      } catch {
        continue;
      }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
      for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_')) url.searchParams.delete(key);
      url.hash = '';
      if (inThisAnswer.has(url.href)) continue;
      inThisAnswer.add(url.href);
      const host = url.hostname.replace(/^www\./, '');
      const page = found.get(url.href) ?? { url: url.href, title: source.title?.trim() || host + url.pathname, host, answers: 0 };
      page.answers += 1;
      found.set(url.href, page);
    }
  }
  return [...found.values()].sort((a, b) => b.answers - a.answers);
}
