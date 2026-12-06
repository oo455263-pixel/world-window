

import {
  generateGroqText,
  GroqProviderError,
} from "./groq";
import { generateOpenRouterText } from "./openrouter";
import { generateCloudflareText } from "./cloudflare";

type ProviderName =
  | "gemini"
  | "groq"
  | "openrouter"
  | "cloudflare";

type ProviderStatus = {
  name: ProviderName;
  configured: boolean;
  cooldownUntil: number;
  failures: number;
  lastError: string | null;
  lastUsedAt: number | null;
};

const QUOTA_COOLDOWN_MS =
  15 * 60 * 1000;

const RATE_LIMIT_COOLDOWN_MS =
  60 * 1000;

const TEMPORARY_ERROR_COOLDOWN_MS =
  30 * 1000;

const GENERAL_ERROR_COOLDOWN_MS =
  60 * 1000;

const providers: Record<
  ProviderName,
  ProviderStatus
> = {
  gemini: {
    name: "gemini",
    configured: Boolean(
      process.env.GEMINI_API_KEY
    ),
    cooldownUntil: 0,
    failures: 0,
    lastError: null,
    lastUsedAt: null,
  },

  groq: {
    name: "groq",
    configured: Boolean(
      process.env.GROQ_API_KEY
    ),
    cooldownUntil: 0,
    failures: 0,
    lastError: null,
    lastUsedAt: null,
  },

  openrouter: {
    name: "openrouter",
    configured: Boolean(
      process.env.OPENROUTER_API_KEY
    ),
    cooldownUntil: 0,
    failures: 0,
    lastError: null,
    lastUsedAt: null,
  },

  cloudflare: {
    name: "cloudflare",
    configured: Boolean(
      process.env.CLOUDFLARE_ACCOUNT_ID &&
      process.env.CLOUDFLARE_API_TOKEN
    ),
    cooldownUntil: 0,
    failures: 0,
    lastError: null,
    lastUsedAt: null,
  },
};

const priority: ProviderName[] = [
  "gemini",
  "groq",
  "openrouter",
  "cloudflare",
];

function getErrorMessage(
  error: unknown
): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

function isQuotaError(
  error: unknown
): boolean {
  const message =
    getErrorMessage(error).toLowerCase();

  return (
    message.includes("quota") ||
    message.includes("resource_exhausted") ||
    message.includes("insufficient_quota") ||
    message.includes("billing limit") ||
    message.includes("limit exceeded") ||
    message.includes("credits exhausted")
  );
}

function isRateLimitError(
  error: unknown
): boolean {
  const message =
    getErrorMessage(error).toLowerCase();

  return (
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  );
}

function isTemporaryError(
  error: unknown
): boolean {
  const message =
    getErrorMessage(error).toLowerCase();

  return (
    message.includes("503") ||
    message.includes("502") ||
    message.includes("500") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("temporarily unavailable") ||
    message.includes("fetch failed") ||
    message.includes("network") ||
    message.includes("connection")
  );
}

function getCooldownDuration(
  error: unknown
): number {
  if (isQuotaError(error)) {
    return QUOTA_COOLDOWN_MS;
  }

  if (isRateLimitError(error)) {
    return RATE_LIMIT_COOLDOWN_MS;
  }

  if (isTemporaryError(error)) {
    return TEMPORARY_ERROR_COOLDOWN_MS;
  }

  return GENERAL_ERROR_COOLDOWN_MS;
}

function recordSuccess(
  provider: ProviderName
): void {
  const status = providers[provider];

  status.cooldownUntil = 0;
  status.failures = 0;
  status.lastError = null;
  status.lastUsedAt = Date.now();

  console.info(
    `[AI Provider] ${provider} completed successfully.`
  );
}

function recordFailure(
  provider: ProviderName,
  error: unknown
): void {
  const status = providers[provider];

  status.failures += 1;
  status.lastError = getErrorMessage(error);

  status.cooldownUntil =
    Date.now() +
    getCooldownDuration(error);

  console.warn(
    `[AI Provider] ${provider} failed. ` +
      `Cooldown until ${new Date(
        status.cooldownUntil
      ).toISOString()}.`,
    status.lastError
  );
}

async function executeProvider(
  provider: ProviderName,
  prompt: string
): Promise<string> {
  switch (provider) {
    case "gemini": {
      const { generateGeminiText } = await import("../gemini");
      return generateGeminiText(prompt);
    }

    case "groq":
      return generateGroqText(prompt);

    case "openrouter":
      return generateOpenRouterText(prompt);

    case "cloudflare":
      return generateCloudflareText(prompt);
  }
}

export async function generateAIText(
  prompt: string
): Promise<string> {
  const configuredProviders =
    priority.filter(
      (provider) =>
        providers[provider].configured
    );

  if (configuredProviders.length === 0) {
    throw new Error(
      "لا يوجد مزوّد ذكاء اصطناعي مُعدّ حالياً."
    );
  }

  const now = Date.now();

  const eligible =
    configuredProviders.filter(
      (provider) =>
        providers[provider].cooldownUntil <= now
    );

  // نستخدم المزوّدات التي انتهت فترة توقفها
  // أولاً، حسب ترتيب الأولوية.
  const candidates =
    eligible.length > 0
      ? eligible
      : [...configuredProviders].sort(
          (a, b) =>
            providers[a].cooldownUntil -
            providers[b].cooldownUntil
        );

  const errors: string[] = [];

  for (const provider of candidates) {
    try {
      console.info(
        `[AI Provider] Attempting ${provider}...`
      );

      const result =
        await executeProvider(
          provider,
          prompt
        );

      if (
        !result ||
        !result.trim()
      ) {
        throw new Error(
          `${provider} returned an empty response.`
        );
      }

      recordSuccess(provider);

      return result.trim();
    } catch (error) {
      recordFailure(provider, error);

      errors.push(
        `${provider}: ${getErrorMessage(error)}`
      );

      // فشل المزوّد الحالي لا يوقف
      // محاولة المزوّد التالي.
      continue;
    }
  }

  throw new Error(
    "تعذر إنشاء المحتوى باستخدام جميع المزوّدات المُعدّة. " +
      errors.join(" | ")
  );
}

export function getAIProviderStatus() {
  const now = Date.now();

  return priority.map(
    (providerName) => {
      const provider =
        providers[providerName];

      return {
        name: provider.name,

        configured:
          provider.configured,

        available:
          provider.configured &&
          provider.cooldownUntil <= now,

        failures:
          provider.failures,

        cooldownUntil:
          provider.cooldownUntil > now
            ? new Date(
                provider.cooldownUntil
              ).toISOString()
            : null,

        lastError:
          provider.lastError,

        lastUsedAt:
          provider.lastUsedAt
            ? new Date(
                provider.lastUsedAt
              ).toISOString()
            : null,
      };
    }
  );
}
