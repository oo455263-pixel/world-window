
"use client";

import { useState } from "react";

type EditedArticle = {
  title: string;
  summary: string;
  content: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  verificationNotes: string[];
  unsupportedClaims: string[];
};

type Props = {
  articleId: string;
  originalTitle: string;
  originalContent: string;
};

export default function AiArticleAssistant({
  articleId,
  originalTitle,
  originalContent,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<EditedArticle | null>(null);
  const [copied, setCopied] = useState("");
  const [draftApplied, setDraftApplied] = useState(false);

  async function handleEdit() {
    setLoading(true);
    setError("");
    setResult(null);
    setDraftApplied(false);

    try {
      const response = await fetch(
        `/api/admin/articles/${encodeURIComponent(articleId)}/ai-edit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "تعذرت عملية التحرير.");
      }

      if (!data.edited) {
        throw new Error("لم تصل نتيجة التحرير بصورة صحيحة.");
      }

      setResult(data.edited as EditedArticle);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء الاتصال بمحرك التحرير.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function copyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 2000);
    } catch {
      setError("تعذر النسخ. يمكنك تحديد النص ونسخه يدوياً.");
    }
  }

  function copyFullArticle() {
    if (!result) return;

    const text = [
      `العنوان:\n${result.title}`,
      `المقدمة:\n${result.summary}`,
      `المتن:\n${result.content}`,
      `عنوان SEO:\n${result.seoTitle}`,
      `وصف SEO:\n${result.seoDescription}`,
      `الكلمات المفتاحية:\n${result.keywords.join("، ")}`,
    ].join("\n\n");

    void copyText("المقال كاملاً", text);
  }

  function useDraftInEditor() {
    if (!result) return;

    window.dispatchEvent(
      new CustomEvent("nafedat:use-ai-draft", {
        detail: {
          title: result.title,
          summary: result.summary,
          content: result.content,
          seoTitle: result.seoTitle,
          seoDescription: result.seoDescription,
          keywords: result.keywords,
        },
      }),
    );

    setDraftApplied(true);
  }

  return (
    <section
      dir="rtl"
      className="mb-8 rounded-2xl border border-violet-200 bg-white p-6 shadow-sm"
    >
      <div className="mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-lg bg-violet-100 px-3 py-2 text-sm font-bold text-violet-800">
            غرفة التحرير الذكية
          </span>

          <span className="text-xs text-slate-500">
           مدعومة بمحرك الذكاء الاصطناعي متعدد المزوّدات
          </span>
        </div>

        <h2 className="mt-4 text-xl font-bold text-slate-900">
          التحرير الصحفي بالذكاء الاصطناعي
        </h2>

        <p className="mt-2 text-sm leading-7 text-slate-600">
          حلّل الخبر الأصلي وأنشئ مسودة صحفية جديدة مع الحفاظ على المصدر
          وإظهار المعلومات التي تحتاج إلى مراجعة.
        </p>
      </div>

      <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="mb-2 font-bold text-slate-800">
          عنوان الخبر الأصلي
        </h3>

        <p className="text-sm leading-7 text-slate-700">
          {originalTitle}
        </p>

        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-blue-700">
            عرض المحتوى الأصلي
          </summary>

          <p className="mt-3 whitespace-pre-wrap text-sm leading-8 text-slate-600">
            {originalContent}
          </p>
        </details>
      </div>

      <button
        type="button"
        onClick={handleEdit}
        disabled={loading}
        className="w-full rounded-xl bg-violet-700 px-5 py-4 font-bold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading
          ? "جاري تحليل الخبر وإعداد المسودة..."
          : "حرّر الخبر بالذكاء الاصطناعي"}
      </button>

      {loading && (
        <p className="mt-3 text-center text-sm text-slate-500">
          قد تستغرق العملية بعض الوقت حسب حجم الخبر واستجابة الخدمة.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-7 text-red-700"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-slate-900">
              المسودة الصحفية الجديدة
            </h3>

            <button
              type="button"
              onClick={copyFullArticle}
              className="rounded-lg border border-violet-300 px-4 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50"
            >
              {copied === "المقال كاملاً"
                ? "تم النسخ"
                : "نسخ المقال كاملاً"}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-bold text-slate-800">العنوان الصحفي</h4>

            <p className="mt-2 text-lg font-bold leading-8 text-slate-900">
              {result.title}
            </p>

            <CopyButton
              label="العنوان"
              value={result.title}
              copied={copied}
              onCopy={copyText}
            />
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-bold text-slate-800">المقدمة</h4>

            <p className="mt-2 whitespace-pre-wrap text-sm leading-8 text-slate-700">
              {result.summary}
            </p>

            <CopyButton
              label="المقدمة"
              value={result.summary}
              copied={copied}
              onCopy={copyText}
            />
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-bold text-slate-800">المتن الصحفي</h4>

            <p className="mt-2 whitespace-pre-wrap text-sm leading-8 text-slate-700">
              {result.content}
            </p>

            <CopyButton
              label="المتن"
              value={result.content}
              copied={copied}
              onCopy={copyText}
            />
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <h4 className="font-bold text-blue-900">
              تحسين محركات البحث SEO
            </h4>

            <p className="mt-3 text-sm font-semibold text-blue-900">
              عنوان SEO
            </p>

            <p className="mt-1 text-sm leading-7 text-blue-800">
              {result.seoTitle}
            </p>

            <p className="mt-3 text-sm font-semibold text-blue-900">
              وصف SEO
            </p>

            <p className="mt-1 text-sm leading-7 text-blue-800">
              {result.seoDescription}
            </p>

            <p className="mt-3 text-sm font-semibold text-blue-900">
              الكلمات المفتاحية
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
              {result.keywords.map((keyword, index) => (
                <span
                  key={`${keyword}-${index}`}
                  className="rounded-full bg-white px-3 py-1 text-xs text-blue-800"
                >
                  {keyword}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h4 className="font-bold text-amber-900">
              معلومات تحتاج إلى تحقق
            </h4>

            {result.verificationNotes.length > 0 ? (
              <ul className="mt-3 list-disc space-y-2 pr-5 text-sm leading-7 text-amber-900">
                {result.verificationNotes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-amber-800">
                لم يقترح المحرك نقاط تحقق إضافية، وهذا لا يعني أن الخبر
                تم التحقق منه.
              </p>
            )}
          </div>

          {result.unsupportedClaims.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <h4 className="font-bold text-red-900">
                ادعاءات غير مسندة تحتاج إلى مراجعة
              </h4>

              <ul className="mt-3 list-disc space-y-2 pr-5 text-sm leading-7 text-red-800">
                {result.unsupportedClaims.map((claim, index) => (
                  <li key={index}>{claim}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={useDraftInEditor}
            className="w-full rounded-xl bg-violet-700 px-5 py-4 font-bold text-white transition hover:bg-violet-800"
          >
            استخدام المسودة في المحرر
          </button>

          {draftApplied && (
            <p
              role="status"
              className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm leading-7 text-green-800"
            >
              تم إرسال المسودة إلى المحرر. لن تُحفظ التعديلات أو تُنشر
              إلا بعد اتخاذ القرار من المحرر.
            </p>
          )}

          <div className="rounded-xl bg-slate-100 p-4 text-sm leading-7 text-slate-700">
            هذه نتيجة أولية غير محفوظة. لم يتم تعديل الخبر الأصلي أو
            نشر أي محتوى. راجع المعلومات قبل اعتماد المسودة.
          </div>
        </div>
      )}
    </section>
  );
}

function CopyButton({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: string;
  onCopy: (label: string, value: string) => Promise<void>;
}) {
  return (
    <button
      type="button"
      onClick={() => void onCopy(label, value)}
      className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
    >
      {copied === label ? "تم النسخ" : `نسخ ${label}`}
    </button>
  );
}
