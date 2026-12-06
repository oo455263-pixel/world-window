
const CLOUDFLARE_MODEL =
  process.env.CLOUDFLARE_AI_MODEL ||
  "@cf/meta/llama-3.1-8b-instruct";

export async function generateCloudflareText(
  prompt: string
): Promise<string> {
  const accountId =
    process.env.CLOUDFLARE_ACCOUNT_ID;

  const apiToken =
    process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    throw new Error(
      "Cloudflare AI credentials are not configured."
    );
  }

  const url =
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_MODEL}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
    }),
    signal: AbortSignal.timeout(60000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.success === false) {
    const message =
      data?.errors?.[0]?.message ||
      `Cloudflare AI request failed: ${response.status}`;

    throw new Error(message);
  }

  const result = data?.result?.response;

  if (
    typeof result !== "string" ||
    !result.trim()
  ) {
    throw new Error(
      "Cloudflare AI returned an empty response."
    );
  }

  return result.trim();
}
