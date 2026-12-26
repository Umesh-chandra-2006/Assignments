"""Language model calls: Gemini first, Groq as backup, canned replies in offline test mode."""
import json
import logging

import httpx

from . import config, offline

log = logging.getLogger("margaret.llm")
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent"
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


class LLMUnavailable(Exception):
    pass


def _strip(schema):
    """Gemini does not need additionalProperties, and older versions reject it."""
    if isinstance(schema, dict):
        return {k: _strip(v) for k, v in schema.items() if k != "additionalProperties"}
    return [_strip(v) for v in schema] if isinstance(schema, list) else schema


async def _gemini(http, system, prompt, schema):
    body = {"systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}]}
    formats = [
        {"responseFormat": {"text": {"mimeType": "application/json", "schema": _strip(schema)}}},
        {"responseMimeType": "application/json", "responseJsonSchema": _strip(schema)},
    ]
    for i, fmt in enumerate(formats):
        r = await http.post(GEMINI_URL.format(config.GEMINI_MODEL), json={**body, "generationConfig": fmt},
                            headers={"x-goog-api-key": config.GEMINI_API_KEY})
        if r.status_code != 400 or i == len(formats) - 1:
            break
    r.raise_for_status()
    data = r.json()
    parts = data["candidates"][0]["content"]["parts"]
    text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
    u = data.get("usageMetadata", {})
    return text, u.get("promptTokenCount", 0), u.get("candidatesTokenCount", 0) + u.get("thoughtsTokenCount", 0)


async def _groq(http, system, prompt, schema):
    body = {"model": config.GROQ_MODEL, "reasoning_effort": "low",
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            "response_format": {"type": "json_schema",
                                "json_schema": {"name": "result", "strict": True, "schema": schema}}}
    r = await http.post(GROQ_URL, json=body, headers={"Authorization": f"Bearer {config.GROQ_API_KEY}"})
    r.raise_for_status()
    data = r.json()
    u = data.get("usage", {})
    return data["choices"][0]["message"]["content"], u.get("prompt_tokens", 0), u.get("completion_tokens", 0)


def _check(data, schema):
    """Small validator, enough for our own schemas. Raises ValueError on a bad shape."""
    kind = schema["type"]
    if kind == "object":
        if not isinstance(data, dict):
            raise ValueError("expected an object")
        return {k: _check(data.get(k), s) for k, s in schema["properties"].items()}
    if kind == "array":
        allowed = schema["items"].get("enum")
        return [x for x in (data or []) if not allowed or x in allowed]
    if not isinstance(data, str) or ("enum" in schema and data not in schema["enum"]):
        raise ValueError(f"unexpected value {data!r}")
    return data.replace("\u2014", ", ").strip()


async def ask(http: httpx.AsyncClient, system: str, prompt: str, schema: dict, usage, session=None, latest="") -> dict:
    """Return validated JSON from the first provider that answers. Tokens are added to `usage`."""
    if config.OFFLINE:
        return offline.answer(schema, session, latest)
    providers = []
    if config.GEMINI_API_KEY:
        providers.append(("gemini", _gemini))
    if config.GROQ_API_KEY:
        providers.append(("groq", _groq))
    for name, call in providers:
        try:
            text, tokens_in, tokens_out = await call(http, system, prompt, schema)
            usage.add_llm(name, tokens_in, tokens_out)
            return _check(json.loads(text), schema)
        except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as e:
            status = getattr(getattr(e, "response", None), "status_code", "")
            log.warning("%s failed: %s %s", name, type(e).__name__, status)
    raise LLMUnavailable
