
const OPENROUTER_API_URL =
  "https://openrouter.ai/api/v1/chat/completions";

export async function generateOpenRouterText(
  prompt: string
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }

  const model =
    process.env.OPENROUTER_MODEL ||
    "meta-llama/llama-3.3-70b-instruct:free";

  const response = await fetch(OPENROUTER_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "X-OpenRouter-Title": "Nafedat Al-Alam",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(60000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      data?.error?.message ||
      `OpenRouter request failed: ${response.status}`;

    throw new Error(message);
  }

  const result =
    data?.choices?.[0]?.message?.content;

  if (typeof result !== "string" || !result.trim()) {
    throw new Error(
      "OpenRouter returned an empty response."
    );
  }

  return result.trim();
}
