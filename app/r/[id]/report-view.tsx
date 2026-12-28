'use client';

import { useMemo, useRef, useState } from 'react';
import { citedPages, mentionsBrand, rivals, score } from '../../../lib/analyze.ts';
import { ENGINE_NAMES, ENGINES, type Answer, type Report } from '../../../lib/types.ts';
import { Grid } from '../../grid.tsx';

interface Shown {
  label: string;
  answers: Answer[];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ReportView({ report }: { report: Report }) {
  const { brand, domain, questions, answers } = report;
  const panel = useRef<HTMLHeadingElement>(null);
  const [shown, setShown] = useState<Shown>({ label: 'Every answer', answers });
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const total = score(answers);
  const others = useMemo(() => rivals(answers, brand, domain), [answers, brand, domain]);
  const pages = useMemo(() => citedPages(answers), [answers]);

  const show = (label: string, list: Answer[]) => {
    setShown({ label, answers: list });
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: 'start' });
    });
  };
  const named = (a: Answer) => a.outcome === 'top' || a.outcome === 'mentioned';

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  }

  return (
    <main>
      <section className="stage">
        <h1 className="medium">ChatGPT named {brand} in {total.mentioned} of {plural(total.counted, 'answer')}</h1>
        <p className="lede">
          It was the first pick in {total.top}.{' '}
          {others[0] && <>The name that came up most among everyone else was {others[0].name}, in {plural(others[0].answers, 'answer')}.</>}
        </p>
        <div className="actions">
          <button type="button" className="primary" onClick={copy}>{copied === 'yes' ? 'Link copied' : 'Copy report link'}</button>
          <a className="quiet" href="/">Check another site</a>
        </div>
        {copied === 'failed' && <p className="alert" role="alert">Your browser blocked copying. Copy the address from the address bar instead.</p>}
        <p className="count">
          {domain}, checked <time dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })} UTC</time>. Select any mark or number to read the answers behind it.
        </p>
        <Grid brand={brand} questions={questions} answers={answers} onPick={(a) => show(`${ENGINE_NAMES[a.engine]}, try ${a.run + 1}`, [a])} />
      </section>

      <div className="body">
        <section aria-labelledby="by-ai">
          <h2 id="by-ai">Does ChatGPT know you</h2>
          <table className="facts">
            <thead><tr><th scope="col">AI</th><th scope="col">Named you</th><th scope="col">Picked you first</th></tr></thead>
            <tbody>
              {ENGINES.map((e) => {
                const s = score(answers, e);
                const mine = answers.filter((a) => a.engine === e);
                return (
                  <tr key={e}>
                    <th scope="row">{ENGINE_NAMES[e]}<small>{report.models[e]}</small></th>
                    <td><button type="button" className="number" onClick={() => show(`${ENGINE_NAMES[e]} answers naming ${brand}`, mine.filter(named))}>{s.mentioned} of {s.counted}</button></td>
                    <td><button type="button" className="number" onClick={() => show(`${ENGINE_NAMES[e]} answers picking ${brand} first`, mine.filter((a) => a.outcome === 'top'))}>{s.top} of {s.counted}</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="rivals">
          <h2 id="rivals">Who else it recommends</h2>
          {others.length === 0 ? <p>None of the answers recommended anyone else by name.</p> : (
            <table className="facts">
              <thead><tr><th scope="col">Name</th><th scope="col">Named in</th><th scope="col">Picked first</th></tr></thead>
              <tbody>
                {others.slice(0, 10).map((r) => {
                  const mine = answers.filter((a) => a.picks.some((p) => p.trim().toLowerCase() === r.name.toLowerCase()));
                  return (
                    <tr key={r.name}>
                      <th scope="row">{r.name}</th>
                      <td><button type="button" className="number" onClick={() => show(`Answers recommending ${r.name}`, mine)}>{plural(r.answers, 'answer')}</button></td>
                      <td><button type="button" className="number" onClick={() => show(`Answers picking ${r.name} first`, mine.filter((a) => a.picks[0]?.trim().toLowerCase() === r.name.toLowerCase()))}>{r.top}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section aria-labelledby="pages" className="wide">
          <h2 id="pages">Pages behind the answers</h2>
          <p>These are the pages ChatGPT cited or found in its search. Being covered on the ones that come up most is a sensible place to start.</p>
          {pages.length === 0 ? <p>No pages were returned with these answers.</p> : (
            <ul className="pages">
              {pages.slice(0, 20).map((p) => (
                <li key={p.url}>
                  <a href={p.url} rel="nofollow noopener noreferrer" target="_blank">{p.title}</a>
                  <span>{p.host}{mentionsBrand(p.host, domain, domain) && ' (your site)'}</span>
                  <button type="button" className="number" onClick={() => show(`Answers using ${p.host}`, answers.filter((a) => citedPages([a]).some((c) => c.url === p.url)))}>{plural(p.answers, 'answer')}</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="answers" className="wide answers">
          <h2 id="answers" ref={panel} tabIndex={-1}>{shown.label} ({shown.answers.length})</h2>
          {shown.answers.length !== answers.length && <button type="button" className="quiet" onClick={() => show('Every answer', answers)}>Show every answer</button>}
          {shown.answers.length === 0 && <p>There are no answers like that in this report.</p>}
          {[...shown.answers].sort((a, b) => a.question - b.question || ENGINES.indexOf(a.engine) - ENGINES.indexOf(b.engine) || a.run - b.run).map((a) => (
            <details key={`${a.question}-${a.engine}-${a.run}`} open={shown.answers.length === 1}>
              <summary>
                <span className={`mark ${a.outcome}`} aria-hidden="true" />
                <span>{questions[a.question]}</span>
                <small>{ENGINE_NAMES[a.engine]}, try {a.run + 1}</small>
              </summary>
              {a.outcome === 'failed' ? <p>ChatGPT didn&rsquo;t answer in time. It isn&rsquo;t counted in any number.</p> : (
                <>
                  <p className="count">{a.picks.length ? `Recommended: ${a.picks.join(', ')}` : 'Recommended no one by name'}</p>
                  <div className="raw">{a.text}</div>
                </>
              )}
            </details>
          ))}
        </section>
      </div>
    </main>
  );
}
