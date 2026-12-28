import { createHash } from 'node:crypto';
import { Redis } from '@upstash/redis';
import type { Plan, Report } from './types.ts';

const DAY = 86_400;
const PLAN_TTL = DAY;
const REPORT_TTL = 180 * DAY;

interface Backend {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttl: number): Promise<void>;
  incr(key: string, ttl: number): Promise<number>;
  decr(key: string): Promise<void>;
}

function redisBackend(url: string, token: string): Backend {
  const redis = new Redis({ url, token });
  return {
    get: (key) => redis.get(key),
    set: async (key, value, ttl) => void (await redis.set(key, value, { ex: ttl })),
    incr: async (key, ttl) => {
      const [count] = await redis.multi().incr(key).expire(key, ttl).exec<[number, number]>();
      return count;
    },
    decr: async (key) => void (await redis.decr(key)),
  };
}

function memoryBackend(): Backend {
  const data = new Map<string, unknown>();
  return {
    get: async <T,>(key: string) => (data.get(key) as T | undefined) ?? null,
    set: async (key, value) => void data.set(key, value),
    incr: async (key) => {
      const next = ((data.get(key) as number | undefined) ?? 0) + 1;
      data.set(key, next);
      return next;
    },
    decr: async (key) => void data.set(key, ((data.get(key) as number | undefined) ?? 1) - 1),
  };
}

const shared = globalThis as typeof globalThis & { shortlistStore?: Backend };

function store(): Backend {
  if (shared.shortlistStore) return shared.shortlistStore;
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (url && token) return (shared.shortlistStore = redisBackend(url, token));
  // Without the database there are no spending limits, so production must refuse to run.
  if (process.env.NODE_ENV === 'production') throw new Error('KV_REST_API_URL and KV_REST_API_TOKEN are required.');
  return (shared.shortlistStore = memoryBackend());
}

export const savePlan = (plan: Plan) => store().set(`plan:${plan.id}`, plan, PLAN_TTL);
export const getPlan = (id: string) => store().get<Plan>(`plan:${id}`);
export const getCachedPlan = (domain: string) => store().get<Plan>(`plan-for:${domain}`);
export const cachePlan = (plan: Plan) => store().set(`plan-for:${plan.domain}`, plan, PLAN_TTL);

export const getReport = (id: string) => store().get<Report>(`report:${id}`);

const sameCheck = (domain: string, questions: string[]) =>
  `check-for:${createHash('sha256').update(JSON.stringify([domain, questions])).digest('hex')}`;

export async function saveReport(report: Report): Promise<void> {
  await store().set(`report:${report.id}`, report, REPORT_TTL);
  await store().set(sameCheck(report.domain, report.questions), report.id, DAY);
}

export const recentReportId = (domain: string, questions: string[]) => store().get<string>(sameCheck(domain, questions));

const limit = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export type Limited = 'visitor' | 'site' | null;

/** Counts one use against the visitor and the whole site, and says which limit stopped it, if any. */
export async function takeTurn(kind: 'plan' | 'check', ip: string): Promise<Limited> {
  const day = new Date().toISOString().slice(0, 10);
  const visitor = createHash('sha256').update(`${day}:${ip}`).digest('hex').slice(0, 24);
  const perVisitor = kind === 'check' ? limit('CHECKS_PER_VISITOR', 2) : limit('PLANS_PER_VISITOR', 10);
  const perDay = kind === 'check' ? limit('CHECKS_PER_DAY', 8) : limit('PLANS_PER_DAY', 200);
  const visitorKey = `use:${kind}:${day}:${visitor}`;
  const siteKey = `use:${kind}:${day}`;
  if ((await store().incr(visitorKey, DAY)) > perVisitor) return 'visitor';
  if ((await store().incr(siteKey, DAY)) > perDay) {
    await store().decr(visitorKey);
    return 'site';
  }
  return null;
}
