import { AppError } from "./errors.js";

const TIMEOUT_MS = 30000;

// Send a prompt and get back an object that passes isValid.
// If a model replies with bad JSON it is asked once more. If a model is
// unavailable, or fails twice, the backup model is tried.
// A lower temperature gives steadier answers; 1 gives more variety.
// effort is how much the model thinks first: "low", "medium" or "high".
export async function askLLM({ system, prompt, schema, isValid, temperature = 1, effort = "low" }) {
  const env = process.env;
  const models = [
    { key: env.LLM_API_KEY, model: env.LLM_MODEL },
    { key: env.LLM_FALLBACK_API_KEY, model: env.LLM_FALLBACK_MODEL },
  ].filter((option) => option.key && option.model);

  if (models.length === 0) {
    throw new AppError(500, "The server is missing LLM_API_KEY or LLM_MODEL.");
  }

  for (const { key, model } of models) {
    const call = model.startsWith("gemini") ? callGemini : callGroq;
    for (let attempt = 1; attempt <= 2; attempt++) {
      let reply;
      try {
        reply = await call({ key, model, system, prompt, schema, temperature, effort });
      } catch (error) {
        console.error(`LLM call failed (${model}): ${error.message}`);
        break; // unavailable or rate-limited: move on to the backup
      }
      const value = parseJson(reply);
      if (value && isValid(value)) return value;
      console.error(`LLM sent an invalid reply (${model}, attempt ${attempt})`);
    }
  }
  throw new AppError(502, "The AI model is not responding properly. Please try again in a minute.");
}

function parseJson(reply) {
  try {
    return JSON.parse(reply);
  } catch {
    return null;
  }
}

// Docs: https://ai.google.dev/gemini-api/docs/generate-content/structured-output
async function callGemini({ key, model, system, prompt, schema, temperature, effort }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const data = await postJson(url, { "x-goog-api-key": key }, {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature,
      thinkingConfig: { thinkingLevel: effort }, // needs Gemini 3 or newer
      responseFormat: { text: { mimeType: "APPLICATION_JSON", schema } },
    },
  });
  return data.candidates[0].content.parts.map((part) => part.text || "").join("");
}

// Docs: https://console.groq.com/docs/structured-outputs
async function callGroq({ key, model, system, prompt, schema, temperature, effort }) {
  const url = "https://api.groq.com/openai/v1/chat/completions";
  const data = await postJson(url, { authorization: `Bearer ${key}` }, {
    model,
    temperature,
    reasoning_effort: effort, // more thinking is slower and uses more of the token limit
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "result", strict: true, schema },
    },
  });
  return data.choices[0].message.content;
}

async function postJson(url, headers, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    const details = (await response.text()).slice(0, 300);
    throw new Error(`HTTP ${response.status}: ${details}`);
  }
  return response.json();
}
