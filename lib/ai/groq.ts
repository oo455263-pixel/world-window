
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";

export class GroqProviderError extends Error {
  status: number;
  retryable: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GroqProviderError";
    this.status = status;
    this.retryable = status === 429 || status >= 500;
  }
}

export async function generateGroqText(
  prompt: string
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured.");
  }

  if (!prompt.trim()) {
    throw new Error("The AI prompt cannot be empty.");
  }

  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.3,
      max_tokens: 4096,
    }),
    signal: AbortSignal.timeout(40000),
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new GroqProviderError(
      `Groq request failed (${response.status}): ${errorBody.slice(0, 500)}`,
      response.status
    );
  }

  const data = await response.json();

  const text = data?.choices?.[0]?.message?.content;

  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Groq returned an empty response.");
  }

  return text.trim();
}
