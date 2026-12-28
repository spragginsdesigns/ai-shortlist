# Changelog

## Unreleased

- Calls OpenAI directly with `OPENAI_API_KEY` instead of going through Vercel AI Gateway, which refuses every call until the account has a card.
- ChatGPT is now the only AI checked: 15 answers per report instead of 45. Claude and Perplexity are removed.
- ChatGPT answers and the drafted questions use GPT-6.2 Sol at medium reasoning, with longer time and output limits to fit. Picking names out of answers stays on GPT-6 Luna.

## 0.1.0 (2026-12-27)

First version.

- Enter a site, edit five drafted buyer questions, and watch 45 answers arrive from ChatGPT, Claude and Perplexity models.
- Shareable report: mentions, first picks, other recommendations and source pages, each linked to the raw answers.
- Daily limits per visitor and for the whole site, plus reuse of recent identical checks.
- Sample mode for development with no accounts or cost.
