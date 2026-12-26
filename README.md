# Margaret: care conversation practice

A web prototype where an aged care student talks, by voice, with Margaret: a fictional 82-year-old resident with mild memory loss who doesn't want a shower. She reacts to how she is treated, she can say no, and the session ends with short feedback on communication, consent and dignity.

## Run it

Needs Python 3.11 or newer.

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                # then add your keys
uvicorn app.main:app --reload
```

Open http://localhost:8000 in Chrome. Browsers allow the microphone only on `localhost` or `https`.

| Key | Used for | Needed? |
|---|---|---|
| `DEEPGRAM_API_KEY` | Speech to text, Margaret's voice | Recommended |
| `GEMINI_API_KEY` | Margaret's replies, feedback | Yes, or Groq |
| `GROQ_API_KEY` | Backup for replies and speech to text | Optional |

No keys yet? Set `OFFLINE_TEST_MODE=1` to try the page with canned replies. You have to type in this mode.

## How a turn works

```mermaid
flowchart LR
  A[Hold to talk] --> B[Deepgram speech to text]
  B --> C{Distress rules}
  C -- clear --> X[Step out, neutral voice, trainer]
  C -- otherwise --> D[Language model: check distress, label the turn, write reply]
  D -- genuine distress or crisis --> X
  D --> E[Trust score in code]
  E --> F[Consent guard]
  F --> G[Margaret's voice and captions]
```

| Requirement | Where |
|---|---|
| Voice in and out | `app/speech.py`, `static/app.js` |
| In character, remembers the conversation | `app/persona.py`, `app/session.py` |
| Reacts to rushed or patient students | `app/engine.py` |
| Steps out when a student is distressed | `app/safety.py`, then the model in `app/main.py` |
| Feedback | `app/feedback.py` |

## Tests

```bash
pip install -r requirements-dev.txt
pytest                             # logic and API, no keys needed
python -m scripts.run_scenarios    # 9 scripted students against the real model, needs a key
```

## Deploy

The `Dockerfile` runs on any Docker host that provides HTTPS. Set the keys as environment variables there. Run one instance only, because sessions are kept in memory. Anyone with the link uses your quota, so `MAX_SESSIONS_PER_DAY` (default 40) caps it.

## Privacy

Audio is never written to disk by this app, and transcripts are not either unless you set `RUN_LOG=1`. That setting is for testing: it saves the words, timings and cost of each session in `runs/`, and the start page says so. Leave it off for real students. Sessions live in memory; expired ones (over an hour old) are cleared when the next session starts. Audio goes to Deepgram (or Groq) and text to Google (or Groq). Google may use free tier content to improve its products, so use a paid tier before any real student uses this.
