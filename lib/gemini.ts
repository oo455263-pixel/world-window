
import { GoogleGenAI } from "@google/genai";

// لا يتم إنشاء اتصال Gemini عند تحميل الملف.
// يُطلب المفتاح فقط عند استدعاء إحدى وظائف Gemini.
function getAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY غير مهيأ.");
  }

  return new GoogleGenAI({ apiKey });
}

export async function generateGeminiText(
  prompt: string
): Promise<string> {
  if (!prompt.trim()) {
    throw new Error("لا يمكن إرسال طلب فارغ إلى Gemini.");
  }

  const response = await getAi().interactions.create({
    model: "gemini-3.5-flash-lite",
    input: prompt,
  });

  const result = response.output_text?.trim();

  if (!result) {
    throw new Error("لم يُرجع Gemini أي نص.");
  }

  return result;
}

export type GeminiGeneratedImage = {
  data: string;
  mimeType: string;
};

type CloudflareImageResponse = {
  success?: boolean;
  errors?: Array<{
    message?: string;
    code?: number;
  }>;
  result?: {
    image?: string;
  };
};

// وظيفة Cloudflare القديمة محفوظة للتوافق مع الملفات التي قد تستوردها.
// لا يتم استدعاؤها أثناء تحميل الملف أو بناء الموقع.
export async function generateGeminiImage(
  prompt: string
): Promise<GeminiGeneratedImage> {
  if (!prompt.trim()) {
    throw new Error("يجب كتابة وصف للصورة أولاً.");
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !token) {
    throw new Error("إعدادات Cloudflare غير مكتملة في ملف البيئة.");
  }

  const endpoint =
    `https://api.cloudflare.com/client/v4/accounts/${accountId}` +
    "/ai/run/@cf/black-forest-labs/flux-1-schnell";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: prompt.trim(),
      steps: 4,
    }),
    cache: "no-store",
  });

  const result =
    (await response.json()) as CloudflareImageResponse;

  if (!response.ok || !result.success) {
    const details =
      result.errors
        ?.map((item) => item.message)
        .filter(Boolean)
        .join("؛ ") || `HTTP ${response.status}`;

    throw new Error(`Cloudflare Workers AI: ${details}`);
  }

  const image = result.result?.image;

  if (!image) {
    throw new Error("لم يُرجع Cloudflare بيانات الصورة.");
  }

  return {
    data: image,
    mimeType: "image/jpeg",
  };
}

export type GeminiSourceCitation = {
  title: string;
  url: string;
  citedText: string;
};

type GeminiSearchInteraction = {
  output_text?: string | null;
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{
        type?: string;
        title?: string;
        url?: string;
        start_index?: number;
        end_index?: number;
      }>;
    }>;
  }>;
};

export async function searchGeminiSources(
  prompt: string
): Promise<{
  text: string;
  sources: GeminiSourceCitation[];
}> {
  if (!prompt.trim()) {
    throw new Error("لا يمكن إرسال طلب بحث فارغ إلى Gemini.");
  }

  const response = await getAi().interactions.create({
    model: "gemini-3.5-flash-lite",
    input: prompt,
    tools: [{ type: "google_search" }],
  });

  const interaction =
    response as unknown as GeminiSearchInteraction;

  const text = interaction.output_text?.trim() ?? "";

  if (!text) {
    throw new Error("لم يُرجع بحث Gemini أي نص.");
  }

  const sources: GeminiSourceCitation[] = [];
  const seen = new Set<string>();

  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output") continue;

    for (const block of step.content ?? []) {
      if (block.type !== "text") continue;

      for (const annotation of block.annotations ?? []) {
        if (
          annotation.type !== "url_citation" ||
          typeof annotation.url !== "string"
        ) {
          continue;
        }

        let parsedUrl: URL;

        try {
          parsedUrl = new URL(annotation.url);
        } catch {
          continue;
        }

        if (
          !["https:", "http:"].includes(parsedUrl.protocol) ||
          seen.has(parsedUrl.toString())
        ) {
          continue;
        }

        seen.add(parsedUrl.toString());

        const citedText =
          typeof block.text === "string" &&
          typeof annotation.start_index === "number" &&
          typeof annotation.end_index === "number"
            ? block.text.slice(
                annotation.start_index,
                annotation.end_index
              )
            : "";

        sources.push({
          title:
            typeof annotation.title === "string" &&
            annotation.title.trim()
              ? annotation.title.trim()
              : parsedUrl.hostname,
          url: parsedUrl.toString(),
          citedText,
        });
      }
    }
  }

  return { text, sources };
}
