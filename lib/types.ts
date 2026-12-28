export const ENGINES = ['chatgpt', 'claude', 'perplexity'] as const;
export type Engine = (typeof ENGINES)[number];

export const ENGINE_NAMES: Record<Engine, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  perplexity: 'Perplexity',
};

export const QUESTION_COUNT = 5;
export const RUNS = 3;
export const TOTAL_ANSWERS = QUESTION_COUNT * RUNS * ENGINES.length;

export interface Plan {
  id: string;
  domain: string;
  brand: string;
  summary: string;
  questions: string[];
}

export interface Source {
  url: string;
  title?: string;
}

/** `failed` answers are shown but never counted in any percentage. */
export type Outcome = 'top' | 'mentioned' | 'absent' | 'failed';

export interface Answer {
  engine: Engine;
  question: number;
  run: number;
  outcome: Outcome;
  text: string;
  /** Products the answer recommends, in the order it ranks them. */
  picks: string[];
  sources: Source[];
}

export interface Report {
  id: string;
  createdAt: string;
  domain: string;
  brand: string;
  questions: string[];
  models: Record<Engine, string>;
  answers: Answer[];
}

export type CheckEvent =
  | { type: 'answer'; answer: Answer }
  | { type: 'done'; id: string }
  | { type: 'error'; message: string };
