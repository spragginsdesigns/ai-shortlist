# AI Shortlist

When buyers ask AI what to use, does it say you?

Enter a website. AI Shortlist drafts five questions a buyer might ask, puts each one to ChatGPT, Claude and Perplexity models three times with web search available, and shows how often the product was named, how often it was the first pick, who was recommended instead, and which pages the answers drew on. Every number opens the answers behind it.

## How it scores

- **The question goes in alone.** No system prompt is added, because any instruction would change what gets recommended.
- **Three tries each.** Answers vary between runs, so the report shows all 45 instead of one lucky or unlucky result.
- **Named** means the brand or its domain appears in the answer as a whole word. This is a text match, with no AI judgment involved.
- **First pick** comes from a small model that lists the recommendations in order. Any name it returns that isn't in the answer is thrown away.
- **Failed answers aren't counted.** If fewer than 27 of the 45 succeed, no report is made.
- **Questions can't name the brand**, since that would guarantee a mention.

## Limits worth knowing

- It calls the models through their APIs. The ChatGPT, Claude and Perplexity apps can answer differently depending on a person's history, location and plan. The models used are named in every report.
- Forty-five answers is a small sample. Treat small differences as noise.
- "Pages behind the answers" includes pages a model found while searching, not only ones it cited.

## Run it

Needs Node 24 or later and pnpm.

```bash
pnpm install
SAMPLE_MODE=1 pnpm dev   # canned answers, no accounts, no cost
```

For real answers, link a Vercel project with AI Gateway credit (the account needs a card on file, or every AI call is refused), run `vercel env pull`, and start it without `SAMPLE_MODE`. Settings are listed in [.env.example](.env.example).

```bash
pnpm test                                        # scoring and address-safety tests
SAMPLE_MODE=1 CHECKS_PER_VISITOR=3 pnpm dev      # then, in another terminal:
node test/api.e2e.ts http://localhost:3000       # the whole API, end to end
```

## Costs and safety

- Per-visitor and whole-site daily limits are counted in Redis before any model is called. Without Redis, production refuses to run.
- Repeating the same check within a day returns the saved report.
- Set a hard cap as well: `vercel ai-gateway budgets set project ai-shortlist --amount 10`.
- The site reader only connects to public addresses, checked at the moment of connection and again after each redirect.
- IP addresses are stored only as a hash that changes daily and expires within a day of last use. Reports are kept for 180 days, are open to anyone with the link, and ask search engines not to list them.

## Layout

| Path | What it does |
| --- | --- |
| `lib/engines.ts` | Asks the models and finds their picks |
| `lib/analyze.ts` | Scoring |
| `lib/site.ts` | Reads the visitor's site safely |
| `lib/store.ts` | Saved reports and limits |
| `app/checker.tsx` | Enter a site, edit questions, watch answers arrive |
| `app/r/[id]` | The report |

MIT licensed.
