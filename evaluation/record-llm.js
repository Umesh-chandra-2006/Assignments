// Wraps fetch so evaluation scripts can save the raw LLM replies and see which
// model answered. API keys are never recorded.
const realFetch = globalThis.fetch;
export const calls = [];

globalThis.fetch = async (url, options) => {
  const response = await realFetch(url, options);
  const isGroq = String(url).includes("api.groq.com");
  const isGemini = String(url).includes("generativelanguage.googleapis.com");
  if (isGroq || isGemini) {
    const data = await response.clone().json().catch(() => null);
    calls.push({
      provider: isGroq ? "groq" : "gemini",
      status: response.status,
      groqRequestsLeftToday: response.headers.get("x-ratelimit-remaining-requests"),
      rawReply: data?.choices?.[0]?.message?.content
        ?? data?.candidates?.[0]?.content?.parts?.map((part) => part.text).join("") ?? null,
    });
  }
  return response;
};

// Call an API handler directly, without starting a server.
export async function callApi(handler, body) {
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; },
  };
  await handler({ method: "POST", headers: {}, body }, res);
  return { status: res.statusCode, data: res.data };
}
