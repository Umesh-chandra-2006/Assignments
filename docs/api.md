# API

Both endpoints accept `POST` with JSON and return JSON. Errors look like `{ "error": "A message safe to show" }`.

## POST /api/questions

```json
{ "repoUrl": "https://github.com/owner/repo", "mode": "viva" }
```

`mode` is optional and defaults to `viva`. The ids are in [Exam modes](modes.md).

```json
{
  "repo": "owner/repo",
  "mode": "viva",
  "files": [{ "path": "src/app.js", "content": "..." }],
  "questions": [{
    "id": 1,
    "file": "src/app.js",
    "startLine": 10,
    "endLine": 14,
    "snippet": "...",
    "question": "What breaks if this timer is never cleared?",
    "expectedPoints": ["...", "..."],
    "explanation": "...",
    "difficulty": "medium"
  }]
}
```

In Built with AI, `files` also contains the README, marked `"isReadme": true`.

## POST /api/grade

| Field | Required | Limit |
|---|---|---|
| `snippet` | Yes | 5,000 characters |
| `question` | Yes | 500 |
| `expectedPoints` | Yes | 1 to 3 points, 500 each |
| `transcript` | Yes | 5,000 |
| `context` | No | Cut to 8,000 |
| `mode` | No | Defaults to `viva` |
| `followUp` | No | `{ question, transcript }`, 500 and 5,000 |
| `appeal` | No | 1,000 |

```json
{
  "verdict": "defended",
  "pointsCovered": ["..."],
  "pointsMissed": [],
  "alternative": null,
  "majorError": false,
  "reason": "You explained ...",
  "followUp": ""
}
```

- `verdict` is `defended`, `partial` or `not_defended`.
- `alternative` is `null`, or a correct reason that was not expected: `{ quote, claim, codeQuote, kind, fullyAnswers }`.
- `followUp` is empty when there is nothing more to ask.

## Errors

| Status | Meaning |
|---|---|
| 400 | Missing or invalid input, such as a bad repo URL or an unknown mode |
| 404 | The repo was not found, or is private |
| 405 | The request was not a `POST` |
| 413 | A field is too long |
| 422 | The repo is empty or has no suitable source files |
| 429 | Too many requests, or GitHub's limit was reached |
| 500 | The AI settings are missing, or something unexpected failed. Details are only in the server log |
| 502 | The AI or GitHub did not respond properly, or no usable questions could be made |

## Rate limits

Per IP address in any 10 minutes: 10 requests to `/api/questions` and 60 to `/api/grade`.

Counts are kept in memory. Vercel can run several copies of the server, each with its own count, so this only slows
casual misuse. People on one network share a limit.

There is no login, so anyone who has the site's address can call these endpoints and use up the AI quota.
