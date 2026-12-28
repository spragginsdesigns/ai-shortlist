import { outcomeOf } from './analyze.ts';
import type { Draft, Slot } from './engines.ts';
import type { Answer } from './types.ts';

const RIVALS = ['Northbeam Notes', 'Papertrail', 'Quillstack', 'Fieldbook', 'Marginalia'];

export function draft(domain: string): Draft {
  const name = domain.split('.')[0]!;
  return {
    brand: name[0]!.toUpperCase() + name.slice(1),
    summary: 'Sample data: a note-taking app for small teams.',
    questions: [
      "What's the best note-taking app for a small team?",
      'Which app should I use to keep meeting notes searchable?',
      'What do freelancers use to organize client notes?',
      "What's a good free app for shared notes?",
      'What are the best alternatives to Evernote?',
    ],
  };
}

export async function answer(slot: Slot, brand: string, domain: string): Promise<Answer> {
  const seed = slot.question * 7 + slot.run * 3 + slot.engine.length;
  await new Promise((resolve) => setTimeout(resolve, 200 + (seed % 9) * 180));
  if (seed % 23 === 0) return { ...slot, text: '', sources: [], picks: [], outcome: 'failed' };
  const picks = [0, 1, 2].map((i) => RIVALS[(seed + i * 2) % RIVALS.length]!);
  if (seed % 4 === 0) picks.unshift(brand);
  else if (seed % 3 === 0) picks.push(brand);
  const text = `Sample answer. My top choice is **${picks[0]}**.\n\n${picks.map((p, i) => `${i + 1}. **${p}**: a solid option for this.`).join('\n')}`;
  return {
    ...slot,
    text,
    picks,
    sources: [
      { url: `https://example.com/best-notes-apps-${seed % 4}`, title: `The best notes apps, compared (${(seed % 4) + 1})` },
      { url: 'https://example.org/team-notes', title: 'Team notes: what we use' },
    ],
    outcome: outcomeOf(text, picks, brand, domain),
  };
}
