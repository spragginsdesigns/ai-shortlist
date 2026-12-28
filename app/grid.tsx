import { ENGINE_NAMES, ENGINES, RUNS, type Answer, type Outcome } from '../lib/types.ts';

const LABELS: Record<Outcome | 'waiting', string> = {
  top: 'First pick',
  mentioned: 'Mentioned',
  absent: 'Not mentioned',
  failed: 'No answer',
  waiting: 'Waiting',
};

interface Props {
  brand: string;
  questions: string[];
  answers: Answer[];
  onPick?: (answer: Answer) => void;
}

export function Grid({ brand, questions, answers, onPick }: Props) {
  const find = (question: number, engine: string, run: number) =>
    answers.find((a) => a.question === question && a.engine === engine && a.run === run);
  return (
    <div className="sheet">
      <table className="grid">
        <caption className="sr">Whether each AI mentioned {brand}, for each question and try</caption>
        <thead>
          <tr>
            <th scope="col">Question</th>
            {ENGINES.map((e) => <th scope="col" key={e}>{ENGINE_NAMES[e]}</th>)}
          </tr>
        </thead>
        <tbody>
          {questions.map((q, question) => (
            <tr key={question}>
              <th scope="row">{q}</th>
              {ENGINES.map((engine) => (
                <td key={engine} data-engine={ENGINE_NAMES[engine]}>
                  <div className="tries">
                    {Array.from({ length: RUNS }, (_, run) => {
                      const answer = find(question, engine, run);
                      const state = answer?.outcome ?? 'waiting';
                      const label = `${ENGINE_NAMES[engine]}, try ${run + 1}: ${LABELS[state]}`;
                      return answer && onPick ? (
                        <button key={run} type="button" className={`mark ${state}`} title={label} aria-label={`${label}. Read the answer`} onClick={() => onPick(answer)} />
                      ) : (
                        <span key={run} className={`mark ${state}`} role="img" aria-label={label} title={label} />
                      );
                    })}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="legend">
        {(['top', 'mentioned', 'absent', 'failed'] as const).map((s) => (
          <li key={s}><span className={`mark ${s}`} aria-hidden="true" />{LABELS[s]}</li>
        ))}
      </ul>
    </div>
  );
}

const EXAMPLE = [
  { question: 'Best invoicing app for freelancers?', marks: 'tmm aaa ttm' },
  { question: 'Simplest way to bill clients monthly?', marks: 'mam aaa mtm' },
  { question: 'Which invoice tool is free to start?', marks: 'aaa ama aam' },
];
const CODES: Record<string, Outcome> = { t: 'top', m: 'mentioned', a: 'absent' };

/** A made-up result, labeled as one, so visitors see what they'll get before they start. */
export function Example() {
  const answers = EXAMPLE.flatMap(({ marks }, question) =>
    marks.split(' ').flatMap((group, e) =>
      [...group].map((code, run): Answer => ({ engine: ENGINES[e]!, question, run, outcome: CODES[code]!, text: '', picks: [], sources: [] })),
    ),
  );
  return (
    <aside className="example" aria-label="Example result with made-up data">
      <p>An example result, with made-up data</p>
      <Grid brand="the example product" questions={EXAMPLE.map((e) => e.question)} answers={answers} />
    </aside>
  );
}
