import assert from 'node:assert/strict';
import { test } from 'node:test';
import { citedPages, keepSpoken, mentions, outcomeOf, rivals, score } from '../lib/analyze.ts';
import type { Answer } from '../lib/types.ts';

const answer = (over: Partial<Answer>): Answer => ({
  engine: 'chatgpt', question: 0, run: 0, outcome: 'absent', text: '', picks: [], sources: [], ...over,
});

test('a brand is matched as a whole word', () => {
  assert.equal(mentions('Try **Linear** first', 'Linear'), true);
  assert.equal(mentions('nonlinear editing', 'Linear'), false);
  assert.equal(mentions('Linearly better', 'Linear'), false);
  assert.equal(mentions('Use Cal.com today', 'cal.com'), true);
  assert.equal(mentions('Use Calxcom today', 'cal.com'), false);
  assert.equal(mentions('anything', ' '), false);
});

test('picks the answer never named are dropped, along with repeats', () => {
  assert.deepEqual(keepSpoken(['Notion', 'Asana', 'notion', ''], 'Notion is the best choice.'), ['Notion']);
});

test('outcome separates first pick, mention and absence', () => {
  assert.equal(outcomeOf('Linear, then Jira', ['Linear', 'Jira'], 'Linear', 'linear.app'), 'top');
  assert.equal(outcomeOf('Jira, then Linear', ['Jira', 'Linear'], 'Linear', 'linear.app'), 'mentioned');
  assert.equal(outcomeOf('see linear.app', [], 'Linear HQ', 'linear.app'), 'mentioned');
  assert.equal(outcomeOf('Jira', ['Jira'], 'Linear', 'linear.app'), 'absent');
});

test('failed answers are left out of the percentages', () => {
  const answers = [answer({ outcome: 'top' }), answer({ outcome: 'mentioned' }), answer({}), answer({ outcome: 'failed' })];
  assert.deepEqual(score(answers), { counted: 3, mentioned: 2, top: 1 });
  assert.deepEqual(score(answers, 'claude'), { counted: 0, mentioned: 0, top: 0 });
});

test('rivals leave out the brand and rank by number of answers', () => {
  const answers = [answer({ picks: ['Jira', 'Linear'] }), answer({ picks: ['jira', 'Asana'] })];
  assert.deepEqual(rivals(answers, 'Linear', 'linear.app'), [
    { name: 'Jira', answers: 2, top: 2 },
    { name: 'Asana', answers: 1, top: 0 },
  ]);
});

test('a page counts once per answer, ignores tracking tags, and must be a web link', () => {
  const pages = citedPages([
    answer({ sources: [{ url: 'https://www.a.com/x?utm_source=openai' }, { url: 'https://www.a.com/x#top' }, { url: 'javascript:alert(1)' }] }),
    answer({ sources: [{ url: 'https://www.a.com/x' }, { url: 'nope' }] }),
  ]);
  assert.deepEqual(pages, [{ url: 'https://www.a.com/x', title: 'a.com/x', host: 'a.com', answers: 2 }]);
});
