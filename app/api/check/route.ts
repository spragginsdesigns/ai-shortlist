import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { mentionsBrand } from '../../../lib/analyze.ts';
import { answerSlot, MODELS, type Slot } from '../../../lib/engines.ts';
import { fail, readJson, visitorIp } from '../../../lib/http.ts';
import { getPlan, recentReportId, saveReport, takeTurn } from '../../../lib/store.ts';
import { ENGINES, QUESTION_COUNT, RUNS, TOTAL_ANSWERS, type Answer, type CheckEvent } from '../../../lib/types.ts';

export const maxDuration = 300;

// 45 answers in three waves, each at most 80 seconds, fits inside maxDuration.
const AT_ONCE = 15;
const ENOUGH_ANSWERS = Math.ceil(TOTAL_ANSWERS * 0.6);

const Body = z.object({
  planId: z.uuid(),
  questions: z.array(z.string().trim().min(8).max(160)).length(QUESTION_COUNT),
});

export async function POST(request: Request) {
  const body = Body.safeParse(await readJson(request));
  if (!body.success) return fail(400, 'Each of the five questions needs 8 to 160 characters.');
  const { planId, questions } = body.data;

  let plan;
  try {
    plan = await getPlan(planId);
    if (!plan) return fail(404, 'These questions have expired. Enter the site again to start over.');
    const named = questions.findIndex((q) => mentionsBrand(q, plan!.brand, plan!.domain));
    if (named >= 0) return fail(400, `Question ${named + 1} names ${plan.brand}. Take the name out, or the AIs will always mention it.`);

    const recent = await recentReportId(plan.domain, questions);
    if (recent) return Response.json({ id: recent });

    const limited = await takeTurn('check', visitorIp(request));
    if (limited === 'visitor') return fail(429, "You've used today's free checks. Come back tomorrow for more.");
    if (limited === 'site') return fail(429, "Today's free checks are all used up. They reset at midnight UTC.");
  } catch (error) {
    console.error('check could not start', error instanceof Error ? `${error.name}: ${error.message}` : 'unknown');
    return fail(503, "We couldn't start the check. Please try again in a few minutes.");
  }

  const { brand, domain } = plan;
  const slots: Slot[] = [];
  for (let run = 0; run < RUNS; run++)
    for (let question = 0; question < QUESTION_COUNT; question++)
      for (const engine of ENGINES) slots.push({ engine, question, run });

  const encoder = new TextEncoder();
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: CheckEvent) => {
        if (open) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      };
      const answers: Answer[] = [];
      let next = 0;
      const worker = async () => {
        while (open && next < slots.length) {
          const slot = slots[next++]!;
          const answer = await answerSlot(slot, questions[slot.question]!, brand, domain);
          answers.push(answer);
          send({ type: 'answer', answer });
        }
      };
      try {
        await Promise.all(Array.from({ length: AT_ONCE }, worker));
        if (!open) return;
        if (answers.filter((a) => a.outcome !== 'failed').length < ENOUGH_ANSWERS) {
          send({ type: 'error', message: 'Too many of the AIs failed to answer for a fair result, so we stopped. Please try again later.' });
        } else {
          const id = randomBytes(9).toString('base64url');
          await saveReport({ id, createdAt: new Date().toISOString(), domain, brand, questions, models: MODELS, answers });
          send({ type: 'done', id });
        }
      } catch (error) {
        console.error('check failed', error instanceof Error ? `${error.name}: ${error.message}` : 'unknown');
        send({ type: 'error', message: "The check finished but we couldn't save it. Please try again later." });
      }
      if (open) controller.close();
    },
    // Closing the tab stops any answers that haven't been asked for yet.
    cancel() {
      open = false;
    },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
}
