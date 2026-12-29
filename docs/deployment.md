# Deployment

## Settings

| Name | Needed | Value |
|---|---|---|
| `LLM_API_KEY` | Yes | A Groq key, or a Gemini key if `LLM_MODEL` starts with `gemini` |
| `LLM_MODEL` | Yes | `openai/gpt-oss-120b` |
| `LLM_FALLBACK_API_KEY` | No | A key for the backup model |
| `LLM_FALLBACK_MODEL` | No | `gemini-3.5-flash-lite` |
| `GITHUB_TOKEN` | No | A token with public read access only. Raises GitHub's limit from 60 to 5,000 requests an hour |

Keys are only used on the server. Never commit `.env`: this repo is public, and `.gitignore` already excludes it.

## On your computer

You need Node 22 or newer. There is nothing to install.

1. Copy `.env.example` to `.env` and fill it in.
2. Run `npm run dev` and open http://localhost:3000. The server restarts when server code changes.
3. Run `npm test`. The tests use fake replies, so they cost nothing.

`dev-server.js` stands in for Vercel and is not used in production.

## On Vercel

The site runs at https://assignments-taupe-nine.vercel.app/ from the `Comsync` branch of
[Umesh-chandra-2006/Assignments](https://github.com/Umesh-chandra-2006/Assignments/tree/Comsync).

To set it up again:

1. Choose **Add New > Project** and import the repo.
2. Set Framework Preset to **Other** and leave the build command empty. Vercel serves `public/` and turns the files in `api/` into functions.
3. Add the settings above under **Settings > Environment Variables**, for Production.
4. Set the production branch to `Comsync`. The repo's default branch is `gemini`, which holds something else.
5. Redeploy. New settings only apply to new deployments.

To publish a change from the local `main` branch:

```
npm test
git push origin main:Comsync
```

Vercel deploys each push. The result appears beside the commit on GitHub.

## Check a deployment

1. Open **See a sample result**. This needs no AI, so it tests only the pages.
2. Take the sample exam. This tests grading and the microphone.
3. Load a real repo. This tests GitHub and question writing.

## Troubleshooting

| Problem | Likely cause |
|---|---|
| "The server is missing LLM_API_KEY or LLM_MODEL" | The settings are missing, misspelled, not set for Production, or were added without redeploying |
| "The AI model is not responding properly" | Both models failed or are out of quota. The function logs show each error |
| "GitHub's request limit was reached" | Add a `GITHUB_TOKEN` |
| An old version is showing | Check that the production branch is `Comsync` and that the latest deployment finished |
| The microphone is unavailable | It needs HTTPS or localhost, and the visitor's permission |

## Capacity

In December 2026, Groq's free tier listed 8,000 tokens a minute and 100 requests a day. An exam uses roughly 5 to 11
requests, so expect about 10 to 20 exams a day, and trouble if several people start at the same moment. After that the
backup model does the work, with weaker questions.
