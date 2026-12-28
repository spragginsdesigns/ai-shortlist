import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { draftPlan } from '../../../lib/engines.ts';
import { fail, readJson, visitorIp } from '../../../lib/http.ts';
import { parseDomain, readSite } from '../../../lib/site.ts';
import { cachePlan, getCachedPlan, savePlan, takeTurn } from '../../../lib/store.ts';
import type { Plan } from '../../../lib/types.ts';

export const maxDuration = 90;

const Body = z.object({ domain: z.string().max(300), about: z.string().trim().max(600).optional() });

export async function POST(request: Request) {
  const body = Body.safeParse(await readJson(request));
  const domain = body.success ? parseDomain(body.data.domain) : null;
  if (!body.success || !domain) return fail(400, "That doesn't look like a website address. Try something like example.com.");
  const about = body.data.about;

  try {
    if (!about) {
      const cached = await getCachedPlan(domain);
      if (cached) return Response.json(cached);
    }
    const limited = await takeTurn('plan', visitorIp(request));
    if (limited) return fail(429, "You've looked up a lot of sites today. Try again tomorrow.");

    const text = about || (await readSite(domain));
    if (!text) return fail(422, `We couldn't read ${domain}. Tell us what it is in a sentence and we'll carry on.`, 'unreadable');

    const plan: Plan = { id: randomUUID(), domain, ...(await draftPlan(domain, text)) };
    await savePlan(plan);
    // A visitor's own description is never shown to the next person who enters the same site.
    if (!about) await cachePlan(plan);
    return Response.json(plan);
  } catch (error) {
    console.error('plan failed', error instanceof Error ? `${error.name}: ${error.message}` : 'unknown');
    return fail(503, "We couldn't write the questions just now. Please try again in a few minutes.");
  }
}
