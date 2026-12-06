
"use client";

import { useState } from "react";

type CategoryOption = {
  id: string;
  name: string;
};

type RadarArticle = {
  id: string;
  sourceName: string;
  title: string;
  summary: string;
  link: string;
  publishedAt: string | null;
  updatedAt?: string | null;
  ageMinutes?: number;
};

type NumericFinding = {
  value: string;
  metricType: string;
  unit: string;
  sourceName: string;
  context: string;
  comparison: "comparable" | "different_metric" | "unclear";
  comparisonNote: string;
  status: "actual" | "expected" | "estimate" | "target" | "under_study" | "unknown";
  stage: "proposed" | "announced" | "final" | "under_review" | "unresolved";
  period: string;
};

type RadarEvent = {
  headline: string;
  summary: string;
  agreements?: string[];
  differences?: string[];
  verificationNeeded?: string[];
  importance: "high" | "medium" | "low";
  priorityScore?: number;
  priorityLabel?: string;
  priorityReasons?: string[];
  priorityBreakdown?: {
    importancePoints: number;
    iraqImpactPoints: number;
    globalImpactPoints: number;
    freshnessPoints: number;
    sourcePoints: number;
    trendPoints: number;
    reliabilityPoints: number;
    verificationPenalty: number;
  };
  sourceCount: number;
  articleCount: number;
  sourceNames: string[];
  independenceStatus?: "supported" | "not_established" | "unknown";
  independenceLabel?: string;
  originalSources?: string[];
  attributionNotes?: string[];
  numericFindings?: NumericFinding[];
  sources: RadarArticle[];
  excludedArticleCount?: number;
  excludedArticles?: {
    id: string;
    sourceName?: string;
    title?: string;
    link?: string;
    reason: string;
  }[];
  latestPublishedAt?: string;
  latestUpdatedAt?: string | null;
  freshnessLabel?: string;
  categoryLabel?: string;
  searchTrend?: {
    label: string;
    matchedTerms: string[];
    matchCount: number;
  };
};

type RadarSingleNews = {
  id: string;
  sourceName: string;
  title: string;
  summary: string;
  link: string;
  publishedAt: string | null;
  updatedAt?: string | null;
  ageMinutes: number;
  freshness: "breaking" | "recent";
  freshnessLabel: string;
  status: "single_source";
  statusLabel: string;
};

type RadarResponse = {
  success?: boolean;
  error?: string;
  message?: string;
  events?: RadarEvent[];
  singleNews?: RadarSingleNews[];
  singleNewsCount?: number;
  fetchedCount?: number;
  freshCount?: number;
  sourcesRead?: number;
  sourceFailures?: string[];
  analyzedAt?: string;
  freshnessWindowDays?: number;
  breakingWindowMinutes?: number;
  trendsAvailable?: boolean;
  trendTermsCount?: number;
  saved?: boolean;
  published?: boolean;
};

type RadarWriteResponse = {
  success?: boolean;
  error?: string;
  saved?: boolean;
  published?: boolean;
  article?: {
    id: string;
    title: string;
    slug: string;
    status: string;
  };
  research?: string;
  researchFallback?: boolean;
  sources?: {
    title: string;
    url: string;
    citedText: string;
  }[];
  draft?: {
    title: string;
    subtitle: string;
    summary: string;
    content: string;
    seoTitle: string;
    seoDescription: string;
    keywords: string[];
    factChecks: string[];
    unresolvedPoints: string[];
    confidenceNotes: string[];
  };
};

export default function NewsRadar({
  categories,
}: {
  categories: CategoryOption[];
}) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RadarResponse | null>(null);
  const [generatingEventKey, setGeneratingEventKey] = useState<string | null>(null);
  const [savingEventKey, setSavingEventKey] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, RadarWriteResponse>>({});
  const [selectedCategories, setSelectedCategories] = useState<Record<string, string>>({});

  async function runRadar() {
    setLoading(true);
    setResult(null);

    try {
      const response = await fetch("/api/admin/news-radar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const data = (await response.json()) as RadarResponse;

      if (!response.ok) {
        setResult({
          error: data.error || "تعذر تشغيل رادار الأخبار.",
          sourceFailures: data.sourceFailures,
        });
        return;
      }

      setResult(data);
    } catch {
      setResult({
        error: "تعذر الاتصال بالخادم. حاول مرة أخرى.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function createDraft(event: RadarEvent, eventKey: string) {
    setGeneratingEventKey(eventKey);

    setDrafts((previous) => ({
      ...previous,
      [eventKey]: {},
    }));

    try {
      const response = await fetch("/api/admin/news-radar/write", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ event }),
      });

      const data = (await response.json()) as RadarWriteResponse;

      if (!response.ok) {
        setDrafts((previous) => ({
          ...previous,
          [eventKey]: {
            error: data.error || "تعذر إنشاء مسودة الخبر.",
          },
        }));
        return;
      }

      setDrafts((previous) => ({
        ...previous,
        [eventKey]: data,
      }));
    } catch {
      setDrafts((previous) => ({
        ...previous,
        [eventKey]: {
          error: "تعذر الاتصال بخدمة إنتاج الخبر.",
        },
      }));
    } finally {
      setGeneratingEventKey(null);
    }
  }

  function updateDraftField(
    eventKey: string,
    field: keyof NonNullable<RadarWriteResponse["draft"]>,
    value: string | string[],
  ) {
    setDrafts((previous) => {
      const current = previous[eventKey];

      if (!current?.draft) {
        return previous;
      }

      return {
        ...previous,
        [eventKey]: {
          ...current,
          draft: {
            ...current.draft,
            [field]: value,
          },
        },
      };
    });
  }

  async function saveDraft(event: RadarEvent, eventKey: string) {
    const draftResult = drafts[eventKey];
    const draft = draftResult?.draft;
    const categoryId = selectedCategories[eventKey];

    if (!draft) {
      return;
    }

    if (!categoryId) {
      alert("يرجى اختيار قسم الخبر أولاً.");
      return;
    }

    setSavingEventKey(eventKey);

    try {
      const response = await fetch("/api/admin/articles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: draft.title,
          content: draft.content,
          summary: draft.summary,
          subtitle: draft.subtitle,
          categoryId,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          keywords: draft.keywords,
          editorialData: {
            research: draftResult.research ?? "",
            sources: (draftResult.sources ?? [])
              .map((source) => ({
                title: String(source.title ?? "").trim().slice(0, 500),
                url: String(source.url ?? "").trim().slice(0, 2000),
                citedText: String(source.citedText ?? "").trim().slice(0, 4000),
              }))
              .filter((source) => source.title && source.url),
            researchFallback: draftResult.researchFallback ?? false,
            factChecks: draft.factChecks ?? [],
            unresolvedPoints: draft.unresolvedPoints ?? [],
            confidenceNotes: draft.confidenceNotes ?? [],
          },
          originalUrl: event.sources?.[0]?.link || undefined,
          originalTitle: event.sources?.[0]?.title || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "تعذر حفظ المسودة.");
      }

      setDrafts((previous) => ({
        ...previous,
        [eventKey]: {
          ...previous[eventKey],
          saved: true,
          article: data.article,
        },
      }));

      alert("تم حفظ الخبر بنجاح كمسودة في قاعدة البيانات.");
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "حدث خطأ أثناء حفظ الخبر.",
      );
    } finally {
      setSavingEventKey(null);
    }
  }

  function formatDate(value: string | null | undefined) {
    if (!value) return "تاريخ غير متوفر";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "تاريخ غير متوفر";
    }

    return date.toLocaleString("ar-IQ", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function getAgeLabel(minutes: number) {
    if (minutes < 60) {
      return `قبل ${minutes} دقيقة`;
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
      return `قبل ${hours} ساعة`;
    }

    const days = Math.floor(hours / 24);

    return `قبل ${days} يوم`;
  }

  const importanceLabel = {
    high: "أهمية مرتفعة",
    medium: "أهمية متوسطة",
    low: "أهمية عادية",
  };

  const importanceStyle = {
    high: "bg-red-100 text-red-800",
    medium: "bg-amber-100 text-amber-800",
    low: "bg-slate-100 text-slate-700",
  };

  const events = result?.events ?? [];
  const singleNews = result?.singleNews ?? [];

  return (
    <section
      dir="rtl"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">📡</span>
            <h2 className="text-xl font-bold text-slate-900">
              رادار الأخبار الذكي
            </h2>
          </div>

          <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
            اكتشف الأحداث التي تتناولها عدة مصادر، وقارن بين
            التغطيات ونقاط الاتفاق والاختلاف والمعلومات التي
            تحتاج إلى تحقق.
          </p>
        </div>

        <button
          type="button"
          onClick={runRadar}
          disabled={loading}
          className="shrink-0 rounded-xl bg-blue-700 px-6 py-3 font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "جارٍ تحليل الأخبار..." : "تشغيل الرادار"}
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">
          تحليل متعدد المصادر
        </span>

        <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-800">
          Gemini AI
        </span>

        <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800">
          دون نشر تلقائي
        </span>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
          نافذة تحليل 30 يومًا
        </span>
      </div>

      {loading && (
        <div className="mt-6 rounded-xl bg-blue-50 p-5 text-center">
          <div className="text-lg font-bold text-blue-800">
            الرادار يعمل الآن
          </div>

          <p className="mt-2 text-sm leading-7 text-blue-700">
            يجلب الأخبار ويكتشف الأحداث المشتركة، ثم يقارن
            روايات المصادر ويحدد المعلومات التي تحتاج إلى تحقق.
          </p>

          <p className="mt-2 text-xs text-blue-600">
            قد تستغرق العملية بعض الوقت.
          </p>
        </div>
      )}

      {result?.error && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="font-bold text-red-800">
            تعذر إكمال التحليل
          </p>

          <p className="mt-2 text-sm leading-6 text-red-700">
            {result.error}
          </p>
        </div>
      )}

      {result?.success && (
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-2xl font-bold text-slate-900">
                {result.sourcesRead ?? 0}
              </div>

              <div className="mt-1 text-xs text-slate-600">
                مصادر تمت قراءتها
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-2xl font-bold text-slate-900">
                {result.fetchedCount ?? 0}
              </div>

              <div className="mt-1 text-xs text-slate-600">
                أخبار جُمعت
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-2xl font-bold text-slate-900">
                {events.length}
              </div>

              <div className="mt-1 text-xs text-slate-600">
                أحداث مشتركة مكتشفة
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-2xl font-bold text-slate-900">
                {result.singleNewsCount ?? singleNews.length}
              </div>

              <div className="mt-1 text-xs text-slate-600">
                أخبار منفردة
              </div>
            </div>
          </div>

          {result.message && (
            <p className="text-sm leading-7 text-slate-600">
              {result.message}
            </p>
          )}

          {result.sourceFailures &&
            result.sourceFailures.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <h3 className="font-bold text-amber-900">
                  مصادر تعذر الوصول إليها
                </h3>

                <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-amber-800">
                  {result.sourceFailures.map((failure, index) => (
                    <li key={index}>{failure}</li>
                  ))}
                </ul>
              </div>
            )}

          {events.length > 0 ? (
            <div className="space-y-4">
              {events.map((event, index) => {
                const agreements = event.agreements ?? [];
                const differences = event.differences ?? [];
                const verificationNeeded =
                  event.verificationNeeded ?? [];

                const articles = event.sources ?? [];
                const eventKey = `${event.headline}-${index}`;
                const draftResult = drafts[eventKey];
                const excludedArticles =
                  event.excludedArticles ?? [];

                return (
                  <article
                    key={`${event.headline}-${index}`}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-500">
                        الحدث {index + 1}
                      </span>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          importanceStyle[event.importance] ??
                          importanceStyle.medium
                        }`}
                      >
                        {importanceLabel[event.importance] ??
                          importanceLabel.medium}
                      </span>

                      {typeof event.priorityScore === "number" && (
                        <span
                          title={(event.priorityReasons ?? []).join(" • ")}
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            event.priorityScore >= 75
                              ? "bg-red-100 text-red-800"
                              : event.priorityScore >= 55
                                ? "bg-orange-100 text-orange-800"
                                : event.priorityScore >= 35
                                  ? "bg-blue-100 text-blue-800"
                                  : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {event.priorityLabel} · {event.priorityScore}/100
                        </span>
                      )}
                    </div>

                    {event.priorityReasons && (
                      <p className="mt-2 text-xs leading-6 text-slate-500">
                        أسباب الترتيب: {event.priorityReasons.join("، ")}
                      </p>
                    )}

                    {event.priorityBreakdown && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-800">
                            تفاصيل نقاط الأولوية التحريرية
                          </h4>
                          <span className="text-xs text-slate-500">
                            مقياس ترتيب من 100 — ليس مقياساً لصحة الخبر
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {[
                            ["أهمية الحدث", event.priorityBreakdown.importancePoints],
                            ["تأثير العراق", event.priorityBreakdown.iraqImpactPoints],
                            ["التأثير العالمي", event.priorityBreakdown.globalImpactPoints],
                            ["حداثة الخبر", event.priorityBreakdown.freshnessPoints],
                            ["تعدد المصادر", event.priorityBreakdown.sourcePoints],
                            ["اتجاه البحث", event.priorityBreakdown.trendPoints],
                            ["تقييم المعلومات", event.priorityBreakdown.reliabilityPoints],
                          ].map(([label, points]) => (
                            <div key={label} className="rounded-lg bg-white p-2">
                              <div className="text-xs text-slate-500">{label}</div>
                              <div className="mt-1 font-bold text-slate-900">
                                +{points}
                              </div>
                            </div>
                          ))}
                          <div className="rounded-lg bg-red-50 p-2">
                            <div className="text-xs text-red-700">
                              خصم التحقق
                            </div>
                            <div className="mt-1 font-bold text-red-800">
                              -{event.priorityBreakdown.verificationPenalty}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <h3 className="mt-3 text-lg font-bold leading-8 text-slate-900">
                      {event.headline}
                    </h3>

                    <p className="mt-2 text-sm leading-7 text-slate-700">
                      {event.summary}
                    </p>

                    <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-bold text-blue-950">
                          غرفة إنتاج الخبر
                        </h4>

                        <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-blue-800">
                          بحث بالمصادر الأصلية
                        </span>
                      </div>

                      <p className="mt-2 text-sm leading-7 text-blue-900">
                        ابحث عن الوثائق والتصريحات والتقارير المرتبطة بهذا الحدث،
                        ثم أنشئ مسودة صحفية موثقة للمراجعة.
                      </p>

                      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                        <select
                          value={selectedCategories[eventKey] ?? ""}
                          onChange={(e) =>
                            setSelectedCategories((previous) => ({
                              ...previous,
                              [eventKey]: e.target.value,
                            }))
                          }
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800"
                        >
                          <option value="">اختر قسم الخبر</option>

                          {categories.map((category) => (
                            <option
                              key={category.id}
                              value={category.id}
                            >
                              {category.name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => createDraft(event, eventKey)}
                          disabled={generatingEventKey !== null}
                          className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {generatingEventKey === eventKey
                            ? "جارٍ البحث والكتابة..."
                            : "إنشاء خبر متكامل"}
                        </button>
                      </div>

                      {generatingEventKey === eventKey && (
                        <p className="mt-3 text-sm leading-7 text-blue-800">
                          يجري البحث عن المصادر وإعداد المسودة. قد تستغرق العملية بعض الوقت.
                        </p>
                      )}

                      {draftResult?.error && (
                        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-7 text-red-800">
                          {draftResult.error}
                        </div>
                      )}

                      {draftResult?.draft && (
                        <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-white p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h5 className="font-bold text-slate-900">
                              مسودة الخبر الناتجة
                            </h5>

                            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                              بانتظار المراجعة البشرية
                            </span>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <label className="mb-2 block text-sm font-bold text-slate-700">
                                العنوان الرئيسي
                              </label>

                              <textarea
                                value={draftResult.draft.title}
                                onChange={(e) =>
                                  updateDraftField(
                                    eventKey,
                                    "title",
                                    e.target.value,
                                  )
                                }
                                rows={3}
                                className="w-full rounded-xl border border-slate-300 p-3 text-lg font-bold leading-8 text-slate-900 focus:border-blue-500 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-2 block text-sm font-bold text-slate-700">
                                العنوان الفرعي
                              </label>

                              <textarea
                                value={draftResult.draft.subtitle}
                                onChange={(e) =>
                                  updateDraftField(
                                    eventKey,
                                    "subtitle",
                                    e.target.value,
                                  )
                                }
                                rows={2}
                                className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-7 text-slate-800 focus:border-blue-500 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-2 block text-sm font-bold text-slate-700">
                                ملخص الخبر
                              </label>

                              <textarea
                                value={draftResult.draft.summary}
                                onChange={(e) =>
                                  updateDraftField(
                                    eventKey,
                                    "summary",
                                    e.target.value,
                                  )
                                }
                                rows={4}
                                className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-7 text-slate-800 focus:border-blue-500 focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-2 block text-sm font-bold text-slate-700">
                                محتوى الخبر
                              </label>

                              <textarea
                                value={draftResult.draft.content}
                                onChange={(e) =>
                                  updateDraftField(
                                    eventKey,
                                    "content",
                                    e.target.value,
                                  )
                                }
                                rows={20}
                                className="w-full rounded-xl border border-slate-300 p-4 text-sm leading-8 text-slate-800 focus:border-blue-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
                            <h6 className="font-bold text-purple-950">
                              تحسين محركات البحث SEO
                            </h6>

                            <div className="mt-4 space-y-4">
                              <div>
                                <label className="mb-2 block text-sm font-bold text-slate-700">
                                  عنوان SEO
                                </label>

                                <input
                                  type="text"
                                  value={draftResult.draft.seoTitle}
                                  onChange={(e) =>
                                    updateDraftField(
                                      eventKey,
                                      "seoTitle",
                                      e.target.value,
                                    )
                                  }
                                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
                                />

                                <p className="mt-1 text-xs text-slate-500">
                                  {draftResult.draft.seoTitle.length} حرف
                                </p>
                              </div>

                              <div>
                                <label className="mb-2 block text-sm font-bold text-slate-700">
                                  وصف SEO
                                </label>

                                <textarea
                                  value={draftResult.draft.seoDescription}
                                  onChange={(e) =>
                                    updateDraftField(
                                      eventKey,
                                      "seoDescription",
                                      e.target.value,
                                    )
                                  }
                                  rows={4}
                                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm leading-7"
                                />

                                <p className="mt-1 text-xs text-slate-500">
                                  {draftResult.draft.seoDescription.length} حرف
                                </p>
                              </div>

                              <div>
                                <label className="mb-2 block text-sm font-bold text-slate-700">
                                  الكلمات المفتاحية
                                </label>

                                <textarea
                                  value={draftResult.draft.keywords.join("، ")}
                                  onChange={(e) =>
                                    updateDraftField(
                                      eventKey,
                                      "keywords",
                                      e.target.value
                                        .split(/[،,]/)
                                        .map((keyword) => keyword.trim())
                                        .filter(Boolean),
                                    )
                                  }
                                  rows={3}
                                  placeholder="الكلمة الأولى، الكلمة الثانية، الكلمة الثالثة"
                                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm leading-7"
                                />

                                <p className="mt-1 text-xs text-slate-500">
                                  افصل الكلمات المفتاحية بفاصلة.
                                </p>
                              </div>
                            </div>
                          </div>

                          {draftResult.draft.factChecks?.length > 0 && (
                            <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                              <h6 className="font-bold text-green-900">
                                معلومات ونتائج فحص المصادر
                              </h6>

                              <ul className="mt-2 list-inside list-disc space-y-2 text-sm leading-7 text-green-900">
                                {draftResult.draft.factChecks.map(
                                  (item, i) => (
                                    <li key={i}>{item}</li>
                                  ),
                                )}
                              </ul>
                            </div>
                          )}

                          {draftResult.draft.unresolvedPoints?.length > 0 && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                              <h6 className="font-bold text-amber-900">
                                نقاط لم تُحسم وتحتاج مراجعة
                              </h6>

                              <ul className="mt-2 list-inside list-disc space-y-2 text-sm leading-7 text-amber-900">
                                {draftResult.draft.unresolvedPoints.map(
                                  (item, i) => (
                                    <li key={i}>{item}</li>
                                  ),
                                )}
                              </ul>
                            </div>
                          )}

                          {draftResult.draft.confidenceNotes?.length > 0 && (
                            <div className="rounded-lg bg-slate-50 p-3">
                              <h6 className="font-bold text-slate-800">
                                ملاحظات المحرر
                              </h6>

                              <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-7 text-slate-700">
                                {draftResult.draft.confidenceNotes.map(
                                  (item, i) => (
                                    <li key={i}>{item}</li>
                                  ),
                                )}
                              </ul>
                            </div>
                          )}

                          {draftResult.sources &&
                            draftResult.sources.length > 0 && (
                              <div>
                                <h6 className="font-bold text-slate-900">
                                  المصادر التي عثر عليها البحث (
                                  {draftResult.sources.length})
                                </h6>

                                <div className="mt-2 space-y-2">
                                  {draftResult.sources.map((source, i) => (
                                    <div
                                      key={`${source.url}-${i}`}
                                      className="rounded-lg border border-slate-200 p-3"
                                    >
                                      <a
                                        href={source.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-sm font-bold leading-6 text-blue-700 hover:underline"
                                      >
                                        {source.title}
                                      </a>

                                      {source.citedText && (
                                        <p className="mt-1 text-xs leading-6 text-slate-600">
                                          موضع الاستشهاد: {source.citedText}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                            {draftResult.saved && draftResult.article ? (
                              <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                                <div className="font-bold text-green-900">
                                  ✓ تم حفظ الخبر في قاعدة البيانات
                                </div>

                                <p className="mt-2 text-sm leading-7 text-green-800">
                                  عنوان الخبر: {draftResult.article.title}
                                </p>

                                <p className="mt-1 text-xs text-green-700">
                                  رقم المقال: {draftResult.article.id}
                                </p>

                                <p className="mt-2 text-sm font-bold text-green-800">
                                  الحالة: مسودة — لم يتم النشر
                                </p>
                              </div>
                            ) : (
                              <>
                                <p className="text-sm leading-7 text-slate-600">
                                  راجع العنوان والمحتوى والمعلومات والمصادر،
                                  ثم احفظ الخبر في قاعدة البيانات.
                                  لن يتم نشره تلقائياً.
                                </p>

                                <button
                                  type="button"
                                  onClick={() => saveDraft(event, eventKey)}
                                  disabled={
                                    savingEventKey === eventKey ||
                                    !selectedCategories[eventKey]
                                  }
                                  className="mt-4 w-full rounded-xl bg-green-700 px-5 py-4 font-bold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {savingEventKey === eventKey
                                    ? "جارٍ حفظ الخبر..."
                                    : "💾 حفظ الخبر كمسودة"}
                                </button>

                                {!selectedCategories[eventKey] && (
                                  <p className="mt-2 text-xs text-red-600">
                                    يجب اختيار قسم الخبر قبل الحفظ.
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {event.categoryLabel && (
                      <div className="mt-3">
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                          {event.categoryLabel}
                        </span>
                      </div>
                    )}

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-blue-50 p-3">
                        <div className="text-2xl font-bold text-blue-900">
                          {event.sourceCount ?? 0}
                        </div>

                        <div className="mt-1 text-xs text-blue-800">
                          مؤسسات إعلامية مختلفة
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <div className="text-2xl font-bold text-slate-900">
                          {event.articleCount ?? articles.length}
                        </div>

                        <div className="mt-1 text-xs text-slate-600">
                          مقالات تناولت الحدث
                        </div>
                      </div>
                    </div>

                    {event.sourceNames &&
                      event.sourceNames.length > 0 && (
                        <div className="mt-3 rounded-lg border border-slate-200 p-3">
                          <h4 className="text-sm font-bold text-slate-800">
                            المؤسسات الإعلامية المشاركة
                          </h4>

                          <div className="mt-2 flex flex-wrap gap-2">
                            {event.sourceNames.map((name, i) => (
                              <span
                                key={`${name}-${i}`}
                                className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800"
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                    <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
                      <h4 className="font-bold text-indigo-950">
                        تقييم استقلال المعلومات ومصادرها
                      </h4>

                      <div className="mt-3">
                        <span
                          className={`inline-flex rounded-full px-3 py-2 text-xs font-bold ${
                            event.independenceStatus === "supported"
                              ? "bg-green-100 text-green-800"
                              : event.independenceStatus === "not_established"
                                ? "bg-amber-100 text-amber-900"
                                : "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {event.independenceLabel ||
                            (event.independenceStatus === "supported"
                              ? "استقلال المعلومات مدعوم بقرائن"
                              : event.independenceStatus === "not_established"
                                ? "استقلال المعلومات غير مثبت"
                                : "استقلال المعلومات غير معروف")}
                        </span>
                      </div>

                      <div className="mt-4">
                        <h5 className="text-sm font-bold text-indigo-950">
                          الجهات الأصلية المنسوب إليها الخبر
                        </h5>

                        {event.originalSources?.length ? (
                          <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-7 text-indigo-900">
                            {event.originalSources.map((source, i) => (
                              <li key={i}>{source}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm leading-7 text-indigo-800">
                            لم تُحدد جهة أصلية بوضوح في المعلومات المتاحة.
                          </p>
                        )}
                      </div>

                      <div className="mt-4">
                        <h5 className="text-sm font-bold text-indigo-950">
                          ملاحظات النقل والإسناد
                        </h5>

                        {event.attributionNotes?.length ? (
                          <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-7 text-indigo-900">
                            {event.attributionNotes.map((note, i) => (
                              <li key={i}>{note}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm leading-7 text-indigo-800">
                            لا تتوفر تفاصيل كافية عن مسار نقل المعلومات.
                          </p>
                        )}
                      </div>
                    </div>

                    {event.numericFindings &&
                      event.numericFindings.length > 0 && (
                        <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-bold text-blue-950">
                              تحليل الأرقام والمؤشرات
                            </h4>

                            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                              {event.numericFindings.length} مؤشر رقمي
                            </span>
                          </div>

                          <p className="mt-2 text-xs leading-6 text-blue-800">
                            يوضح هذا القسم معنى الأرقام ومصادرها، وما إذا
                            كانت تقيس المؤشر نفسه. لا يعني ذلك التحقق
                            المستقل من صحة القيم.
                          </p>

                          <div className="mt-3 space-y-3">
                            {event.numericFindings.map((finding, i) => (
                              <div
                                key={`${finding.value}-${finding.metricType}-${i}`}
                                className="rounded-lg border border-blue-100 bg-white p-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xl font-bold text-slate-900">
                                    {finding.value}
                                  </span>

                                  <span
                                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                                      finding.comparison === "comparable"
                                        ? "bg-green-100 text-green-800"
                                        : finding.comparison === "different_metric"
                                          ? "bg-amber-100 text-amber-900"
                                          : "bg-slate-100 text-slate-700"
                                    }`}
                                  >
                                    {finding.comparison === "comparable"
                                      ? "يمكن مقارنة المؤشر"
                                      : finding.comparison === "different_metric"
                                        ? "مؤشر مختلف — لا تقارن القيم مباشرة"
                                        : "المقارنة غير محسومة"}
                                  </span>
                                </div>

                                <div className="mt-2 text-sm font-bold text-slate-800">
                                  المؤشر: {finding.metricType}
                                </div>

                                <div className="mt-1 text-xs text-slate-600">
                                  الوحدة أو العملة: {finding.unit || "غير محددة"}
                                </div>

                                <div className="mt-2 text-sm leading-6 text-slate-700">
                                  <span className="font-bold">المصدر: </span>
                                  {finding.sourceName || "غير محدد"}
                                </div>

                                {finding.context && (
                                  <p className="mt-2 text-sm leading-6 text-slate-700">
                                    <span className="font-bold">السياق: </span>
                                    {finding.context}
                                  </p>
                                )}

                                <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                                  <div className="rounded-md bg-slate-50 p-2 text-slate-700">
                                    <span className="font-bold">
                                      حالة الرقم:{" "}
                                    </span>
                                    {finding.status === "actual"
                                      ? "فعلي"
                                      : finding.status === "expected"
                                        ? "متوقع"
                                        : finding.status === "estimate"
                                          ? "تقديري"
                                          : finding.status === "target"
                                            ? "مستهدف"
                                            : finding.status === "under_study"
                                              ? "قيد الدراسة"
                                              : "غير محدد"}
                                  </div>

                                  <div className="rounded-md bg-slate-50 p-2 text-slate-700">
                                    <span className="font-bold">
                                      مرحلة الرقم:{" "}
                                    </span>
                                    {finding.stage === "proposed"
                                      ? "مقترح"
                                      : finding.stage === "announced"
                                        ? "معلن"
                                        : finding.stage === "final"
                                          ? "نهائي"
                                          : finding.stage === "under_review"
                                            ? "قيد المراجعة"
                                            : "غير محسوم"}
                                  </div>
                                </div>

                                {finding.period && (
                                  <p className="mt-2 text-xs text-slate-600">
                                    <span className="font-bold">
                                      الفترة الزمنية:{" "}
                                    </span>
                                    {finding.period}
                                  </p>
                                )}

                                {finding.comparisonNote && (
                                  <p className="mt-2 rounded-md bg-slate-50 p-2 text-xs leading-6 text-slate-700">
                                    <span className="font-bold">
                                      ملاحظة المقارنة:{" "}
                                    </span>
                                    {finding.comparisonNote}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <div className="rounded-lg border border-green-100 bg-green-50 p-3">
                        <h4 className="font-bold text-green-900">
                          <span className="ml-1">✓</span>
                          نقاط الاتفاق بين المصادر
                        </h4>

                        {agreements.length > 0 ? (
                          <ul className="mt-3 list-inside list-disc space-y-2 text-sm leading-7 text-green-900">
                            {agreements.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm leading-7 text-green-800">
                            لم تتوفر نقاط اتفاق محددة يمكن إثباتها
                            من المواد المتاحة.
                          </p>
                        )}
                      </div>

                      <div className="rounded-lg border border-amber-100 bg-amber-50 p-3">
                        <h4 className="font-bold text-amber-900">
                          <span className="ml-1">↔</span>
                          الاختلافات بين التغطيات
                        </h4>

                        {differences.length > 0 ? (
                          <ul className="mt-3 list-inside list-disc space-y-2 text-sm leading-7 text-amber-900">
                            {differences.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm leading-7 text-amber-800">
                            لم تظهر اختلافات مثبتة في المعلومات
                            المتاحة، أو لم تكن التفاصيل كافية للمقارنة.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 rounded-lg border border-red-100 bg-red-50 p-3">
                      <h4 className="font-bold text-red-900">
                        <span className="ml-1">!</span>
                        معلومات تحتاج إلى تحقق
                      </h4>

                      {verificationNeeded.length > 0 ? (
                        <ul className="mt-3 list-inside list-disc space-y-2 text-sm leading-7 text-red-900">
                          {verificationNeeded.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm leading-7 text-red-800">
                          لم يحدد التحليل معلومات إضافية تحتاج إلى
                          تحقق، وهذا لا يعني تأكيد صحة جميع الوقائع.
                        </p>
                      )}
                    </div>

                    {event.searchTrend && (
                      <div className="mt-4 rounded-lg border border-purple-100 bg-purple-50 p-3">
                        <h4 className="font-bold text-purple-900">
                          اتجاهات البحث في العراق
                        </h4>

                        <p className="mt-2 text-sm leading-7 text-purple-800">
                          {event.searchTrend.label}
                        </p>

                        {event.searchTrend.matchedTerms?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {event.searchTrend.matchedTerms.map(
                              (term, i) => (
                                <span
                                  key={i}
                                  className="rounded-full bg-white px-3 py-1 text-xs text-purple-800"
                                >
                                  {term}
                                </span>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {excludedArticles.length > 0 && (
                      <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-bold text-orange-900">
                            المقالات المستبعدة من هذا الحدث
                          </h4>

                          <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-800">
                            {event.excludedArticleCount ??
                              excludedArticles.length}{" "}
                            مقال مستبعد
                          </span>
                        </div>

                        <p className="mt-2 text-xs leading-6 text-orange-800">
                          استُبعدت هذه المقالات لأنها لا تتناول
                          الواقعة الأساسية نفسها بصورة مباشرة.
                        </p>

                        <div className="mt-3 space-y-3">
                          {excludedArticles.map((article, i) => (
                            <div
                              key={`${article.id}-${i}`}
                              className="rounded-lg border border-orange-100 bg-white p-3"
                            >
                              <div className="text-xs font-bold text-orange-800">
                                {article.sourceName ||
                                  `معرّف المقال: ${article.id}`}
                              </div>

                              {article.title && (
                                <p className="mt-2 text-sm font-semibold leading-6 text-slate-800">
                                  {article.title}
                                </p>
                              )}

                              <p className="mt-2 text-sm leading-6 text-slate-700">
                                <span className="font-bold text-orange-900">
                                  سبب الاستبعاد:{" "}
                                </span>
                                {article.reason ||
                                  "لم يحدد سبب الاستبعاد."}
                              </p>

                              {article.link && (
                                <a
                                  href={article.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-2 inline-block text-xs font-semibold text-blue-700 hover:underline"
                                >
                                  فتح المقال الأصلي
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <h4 className="font-bold text-slate-900">
                        المقالات والتغطيات الأصلية (
                        {event.articleCount ?? articles.length})
                      </h4>

                      <div className="mt-3 space-y-3">
                        {articles.map((article) => (
                          <div
                            key={article.id}
                            className="rounded-lg bg-slate-50 p-3"
                          >
                            <div className="text-xs font-bold text-blue-800">
                              {article.sourceName}
                            </div>

                            <a
                              href={article.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 block text-sm font-semibold leading-6 text-slate-900 hover:text-blue-700"
                            >
                              {article.title}
                            </a>

                            {article.summary && (
                              <p className="mt-2 text-xs leading-6 text-slate-600">
                                {article.summary}
                              </p>
                            )}

                            <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                              <span>
                                النشر: {formatDate(article.publishedAt)}
                              </span>

                              {article.updatedAt && (
                                <span>
                                  التحديث: {formatDate(article.updatedAt)}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : singleNews.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
              <p className="font-bold text-slate-800">
                لم تُكتشف أحداث مشتركة أو أخبار منفردة في هذه الجولة.
              </p>

              <p className="mt-2 text-sm leading-7 text-slate-600">
                لم توفر المصادر أخباراً مؤرخة تستوفي شروط الرادار
                ضمن نافذة التحليل المحددة.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="font-bold text-slate-800">
                لم تُكتشف أحداث مشتركة في هذه الجولة.
              </p>

              <p className="mt-1 text-sm leading-7 text-slate-600">
                عُثر على أخبار منفردة خلال آخر 30 يومًا.
                هذه الأخبار معروضة للمراجعة ولا تُعد مؤكدة من
                مصادر مستقلة.
              </p>
            </div>
          )}

          {singleNews.length > 0 && (
            <section className="space-y-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  الأخبار المنفردة
                </h3>

                <p className="mt-1 text-sm leading-7 text-slate-600">
                  أخبار منشورة خلال آخر{" "}
                  {result.freshnessWindowDays ?? 30} يومًا،
                  ولم نعثر لها بعد على تغطية مستقلة من مصدر آخر.
                  الأخبار العاجلة تُميز بشكل منفصل إذا نُشرت خلال
                  آخر{" "}
                  {result.breakingWindowMinutes ?? 15} دقيقة.
                </p>
              </div>

              {singleNews.map((article) => (
                <article
                  key={article.id}
                  className="rounded-xl border border-amber-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                      {article.statusLabel}
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        article.freshness === "breaking"
                          ? "bg-red-100 text-red-800"
                          : "bg-blue-50 text-blue-800"
                      }`}
                    >
                      {article.freshnessLabel}
                    </span>
                  </div>

                  <h4 className="mt-3 font-bold leading-7 text-slate-900">
                    <a
                      href={article.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-blue-700"
                    >
                      {article.title}
                    </a>
                  </h4>

                  {article.summary && (
                    <p className="mt-2 text-sm leading-7 text-slate-700">
                      {article.summary}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-bold text-slate-700">
                      المصدر: {article.sourceName}
                    </span>

                    <span>
                      {formatDate(article.publishedAt)} ·{" "}
                      {getAgeLabel(article.ageMinutes)}
                    </span>
                  </div>

                  {article.updatedAt && (
                    <div className="mt-2 text-xs text-slate-500">
                      آخر تحديث للمقال: {formatDate(article.updatedAt)}
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              آخر تحليل:{" "}
              {result.analyzedAt
                ? formatDate(result.analyzedAt)
                : "غير متوفر"}
            </p>

            <p className="text-xs text-slate-500">
              اتجاهات البحث:{" "}
              {result.trendsAvailable
                ? `متاحة (${result.trendTermsCount ?? 0} مصطلح)`
                : "غير متاحة"}
            </p>
          </div>

          <p className="rounded-lg bg-slate-100 p-3 text-xs leading-7 text-slate-600">
            نتائج الرادار مساعدة تحريرية أولية وليست تحققاً مستقلاً
            من صحة الأخبار. تعتمد المقارنة على المعلومات المتاحة
            في عناوين وملخصات المصادر، ولا تعني قراءة النص الكامل
            للمقالات. لم يتم نشر الأخبار تلقائياً.
          </p>
        </div>
      )}
    </section>
  );
}
