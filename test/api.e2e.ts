// Run against `SAMPLE_MODE=1 CHECKS_PER_VISITOR=3 pnpm dev`, freshly started: node test/api.e2e.ts http://localhost:3000
import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://localhost:3000';
const post = (path: string, body: unknown) =>
  fetch(`${base}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

assert.equal((await post('plan', { domain: '127.0.0.1' })).status, 400, 'an IP address is refused');
assert.equal((await post('plan', 'nope')).status, 400, 'broken JSON is refused');
const unreadable = await post('plan', { domain: 'localtest.me' });
assert.equal(unreadable.status, 422, 'a public name for a private address is not read');
assert.equal((await unreadable.json()).code, 'unreadable');

const plan = await (await post('plan', { domain: 'https://www.sureword.app/x' })).json();
assert.equal(plan.domain, 'sureword.app');
const check = (questions: string[], planId = plan.id) => post('check', { planId, questions });
const changed = (first: string) => [first, ...plan.questions.slice(1)];

assert.equal((await check(changed('Is SureWord the best option?'))).status, 400, 'naming the brand is refused');
assert.equal((await check(changed(''))).status, 400, 'an empty question is refused');
assert.equal((await check(plan.questions, '00000000-0000-4000-8000-000000000000')).status, 404, 'an unknown plan is refused');

const run = await check(plan.questions);
const events = (await run.text()).trim().split('\n').map((line) => JSON.parse(line));
assert.equal(events.filter((e) => e.type === 'answer').length, 45);
const { id } = events.at(-1);
assert.match(id, /^[\w-]{12}$/);
assert.deepEqual(await (await check(plan.questions)).json(), { id }, 'the same check reuses its report');

const page = await fetch(`${base}/r/${id}`);
assert.equal(page.status, 200);
assert.match(await page.text(), /noindex/);
assert.equal((await fetch(`${base}/r/abcdefghijkl`)).status, 404);

const more = await Promise.all([1, 2, 3].map((n) => check(changed(`A different question, number ${n}?`))));
assert.deepEqual(more.map((r) => r.status).sort(), [200, 200, 429], 'the visitor limit holds under parallel requests');
await Promise.all(more.map((r) => r.text()));
console.log(`all API checks passed; report ${base}/r/${id}`);
