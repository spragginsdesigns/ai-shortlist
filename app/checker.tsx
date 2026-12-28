'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { TOTAL_ANSWERS, type Answer, type CheckEvent, type Plan } from '../lib/types.ts';
import { Example, Grid } from './grid.tsx';

const OFFLINE = "We couldn't reach the server. Check your connection and try again.";

async function post(url: string, body: unknown): Promise<Response> {
  return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

async function problem(res: Response): Promise<{ message: string; code?: string }> {
  try {
    const data = (await res.json()) as { message?: string; code?: string };
    if (data.message) return { message: data.message, code: data.code };
  } catch {
    // Not one of our own error replies.
  }
  return { message: 'Something went wrong on our side. Please try again in a few minutes.' };
}

export function Checker() {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const [domain, setDomain] = useState('');
  const [about, setAbout] = useState('');
  const [unreadable, setUnreadable] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Answer[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const running = answers !== null;
  const step = running ? 'run' : plan ? 'review' : 'start';
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current !== step) heading.current?.focus();
    lastStep.current = step;
  }, [step]);

  async function start(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await post('/api/plan', { domain, about: unreadable && about.trim() ? about : undefined });
      if (!res.ok) {
        const { message, code } = await problem(res);
        setUnreadable(code === 'unreadable' || (unreadable && res.status !== 400));
        setError(message);
        return;
      }
      const next = (await res.json()) as Plan;
      setPlan(next);
      setQuestions(next.questions);
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  async function run(event: FormEvent) {
    event.preventDefault();
    if (!plan) return;
    setBusy(true);
    setError('');
    let finished = false;
    const stop = (message: string) => {
      finished = true;
      setError(message);
      setAnswers(null);
      setBusy(false);
    };
    try {
      const res = await post('/api/check', { planId: plan.id, questions });
      if (!res.ok || !res.body) return stop((await problem(res)).message);
      if (res.headers.get('content-type')?.includes('application/json')) {
        const { id } = (await res.json()) as { id: string };
        return router.push(`/r/${id}`);
      }
      setAnswers([]);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const message = JSON.parse(line) as CheckEvent;
          if (message.type === 'answer') setAnswers((now) => [...(now ?? []), message.answer]);
          else if (message.type === 'error') stop(message.message);
          else {
            finished = true;
            router.push(`/r/${message.id}`);
          }
        }
      }
      if (!finished) stop('The connection dropped before the check finished. Please try again.');
    } catch {
      if (!finished) stop(OFFLINE);
    }
  }

  const alert = error && <p className="alert" role="alert">{error}</p>;

  if (plan && running) {
    const complete = answers.length === TOTAL_ANSWERS;
    return (
      <section className="stage">
        <h1 ref={heading} tabIndex={-1} className="medium">Asking about {plan.brand}</h1>
        <p className="lede" role="status">
          {complete ? 'All answers are in. Opening your report.' : 'This can take a few minutes. Keep this page open.'}
        </p>
        <progress max={TOTAL_ANSWERS} value={answers.length} aria-label="Answers received" />
        <p className="count">{answers.length} of {TOTAL_ANSWERS} answers in</p>
        <Grid brand={plan.brand} questions={questions} answers={answers} />
      </section>
    );
  }

  if (plan) {
    return (
      <section className="stage">
        <h1 ref={heading} tabIndex={-1} className="medium">Five questions to test {plan.brand} with</h1>
        <p className="lede">{plan.summary} Change any that don&rsquo;t sound like your customers.</p>
        <form onSubmit={run} className="questions">
          <ol>
            {questions.map((q, i) => (
              <li key={i}>
                <input
                  aria-label={`Question ${i + 1}`}
                  value={q}
                  required
                  minLength={8}
                  maxLength={160}
                  placeholder="Write a question a buyer would ask"
                  onChange={(e) => setQuestions(questions.map((old, j) => (j === i ? e.target.value : old)))}
                />
              </li>
            ))}
          </ol>
          {alert}
          <div className="actions">
            <button className="primary" disabled={busy}>{busy ? 'Starting' : 'Ask the AIs'}</button>
            <button type="button" className="quiet" disabled={busy} onClick={() => { setPlan(null); setError(''); }}>Use a different site</button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="stage opening split">
      <div>
      <h1 ref={heading} tabIndex={-1}>When buyers ask AI what to use, does it say you?</h1>
      <p className="lede">Enter your site. ChatGPT, Claude and Perplexity answer {TOTAL_ANSWERS} times between them, and you see who they pick.</p>
      <form onSubmit={start} className="ask">
        <label htmlFor="domain">Your website</label>
        <div className="field">
          <input id="domain" value={domain} onChange={(e) => { setDomain(e.target.value); setUnreadable(false); }} placeholder="example.com" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} required />
          <button className="primary" disabled={busy}>{busy ? 'Reading your site' : 'Check my site'}</button>
        </div>
        {alert}
        {unreadable && (
          <>
            <label htmlFor="about">What is it, and who is it for?</label>
            <textarea id="about" value={about} onChange={(e) => setAbout(e.target.value)} maxLength={600} rows={3} required />
          </>
        )}
        <p className="note">Free, no account. Reports are public to anyone with the link.</p>
      </form>
      </div>
      <Example />
    </section>
  );
}
