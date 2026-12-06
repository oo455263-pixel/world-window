
"use client";
import PosterStudio from "@/app/admin/media/poster-studio/PosterStudio";

import { useEffect, useRef, useState } from "react";

type Category = {
  id: string;
  name: string;
  isActive: boolean;
};

type Region = {
  id: string;
  name: string;
  isActive: boolean;
};

type ArticleData = {
  id: string;
  title: string;
  summary: string;
  content: string;
  categoryId: string;
  regionId: string | null;
  imageUrl: string;
  sourceName: string;
  originalUrl: string | null;
  status: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  keywords?: string[];
};

type EditorValues = {
  title: string;
  summary: string;
  content: string;
  categoryId: string;
  regionId: string;
  imageUrl: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string;
};

type MediaImage = {
  id: string;
  name: string;
  imageUrl: string;
  origin: "UPLOAD" | "EXTERNAL" | "AI_GENERATED";
  originalImageUrl: string | null;
  sourcePageUrl: string | null;
  sourceName: string | null;
  creatorName: string | null;
  creatorProfileUrl?: string | null;
  downloadLocation?: string | null;
  licenseName: string | null;
  licenseUrl: string | null;
  attributionText: string | null;
  altText: string | null;
  rightsVerified: boolean;
  verifiedAt: string | null;
  width: number;
  height: number;
  size: number;
  createdAt: string;
};

export default function ArticleEditor({
  article,
  categories,
  regions,
}: {
  article: ArticleData;
  categories: Category[];
  regions: Region[];
}) {
  const initialKeywords = (article.keywords ?? []).join(", ");

  const [title, setTitle] = useState(article.title);
  const [summary, setSummary] = useState(article.summary);
  const [content, setContent] = useState(article.content);
  const [categoryId, setCategoryId] = useState(article.categoryId);
  const [regionId, setRegionId] = useState(article.regionId ?? "");
  const [imageUrl, setImageUrl] = useState(article.imageUrl);
  const [selectedImageDetails, setSelectedImageDetails] =
    useState<MediaImage | null>(null);

  const [seoTitle, setSeoTitle] = useState(article.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(
    article.seoDescription ?? ""
  );
  const [keywords, setKeywords] = useState(initialKeywords);

  const [savedValues, setSavedValues] = useState<EditorValues>({
    title: article.title,
    summary: article.summary,
    content: article.content,
    categoryId: article.categoryId,
    regionId: article.regionId ?? "",
    imageUrl: article.imageUrl,
    seoTitle: article.seoTitle ?? "",
    seoDescription: article.seoDescription ?? "",
    keywords: initialKeywords,
  });

  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const previewRef = useRef<HTMLElement>(null);

  const [showMediaLibrary, setShowMediaLibrary] = useState(false);
  const [showPosterStudio, setShowPosterStudio] = useState(false);
  const [posterAssetId, setPosterAssetId] = useState("");
  const [mediaImages, setMediaImages] = useState<MediaImage[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState("");

  // البحث الخارجي عن الصور
  const [externalSearchQuery, setExternalSearchQuery] = useState("");
  const [externalSearchResults, setExternalSearchResults] = useState<
    MediaImage[]
  >([]);
  const [searchingExternalImages, setSearchingExternalImages] =
    useState(false);
  const [externalSearchError, setExternalSearchError] = useState("");
  const [savingExternalImageId, setSavingExternalImageId] = useState("");

  // إنشاء الصور بالذكاء الاصطناعي
  const [aiImagePrompt, setAiImagePrompt] = useState("");
  const [generatingAiImage, setGeneratingAiImage] = useState(false);
  const [aiImageError, setAiImageError] = useState("");

  const currentValues: EditorValues = {
    title,
    summary,
    content,
    categoryId,
    regionId,
    imageUrl,
    seoTitle,
    seoDescription,
    keywords,
  };

  const hasUnsavedChanges =
    title !== savedValues.title ||
    summary !== savedValues.summary ||
    content !== savedValues.content ||
    categoryId !== savedValues.categoryId ||
    regionId !== savedValues.regionId ||
    imageUrl !== savedValues.imageUrl ||
    seoTitle !== savedValues.seoTitle ||
    seoDescription !== savedValues.seoDescription ||
    keywords !== savedValues.keywords;

  const selectedCategory = categories.find(
    (category) => category.id === categoryId
  );

  const selectedRegion = regions.find(
    (region) => region.id === regionId
  );

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warnBeforeLeaving);

    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
    };
  }, [hasUnsavedChanges]);

  useEffect(() => {
    function handleAiDraft(event: Event) {
      const customEvent = event as CustomEvent<{
        title: string;
        summary: string;
        content: string;
        seoTitle?: string;
        seoDescription?: string;
        keywords?: string[];
      }>;

      const draft = customEvent.detail;

      if (!draft) return;

      setTitle(draft.title);
      setSummary(draft.summary);
      setContent(draft.content);

      if (draft.seoTitle !== undefined) {
        setSeoTitle(draft.seoTitle);
      }

      if (draft.seoDescription !== undefined) {
        setSeoDescription(draft.seoDescription);
      }

      if (draft.keywords !== undefined) {
        setKeywords(draft.keywords.join(", "));
      }

      setError("");
      setMessage(
        "تم نقل مسودة الذكاء الاصطناعي إلى المحرر. راجعها قبل الحفظ."
      );

      previewRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }

    window.addEventListener("nafedat:use-ai-draft", handleAiDraft);

    return () => {
      window.removeEventListener("nafedat:use-ai-draft", handleAiDraft);
    };
  }, []);

  function goToPreview() {
    previewRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function handleImageUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];

    if (!file) return;

    setError("");
    setMessage("");

    if (file.size > 5 * 1024 * 1024) {
      setError("حجم الصورة يجب ألا يتجاوز 5 ميغابايت.");
      input.value = "";
      return;
    }

    setUploadingImage(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذر رفع الصورة.");
      }

      setImageUrl(result.imageUrl);
      setSelectedImageDetails(null);
      setMessage("تم رفع الصورة بنجاح. احفظ التعديلات لربطها بالخبر.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "حدث خطأ أثناء رفع الصورة."
      );
    } finally {
      setUploadingImage(false);
      input.value = "";
    }
  }

  async function openMediaLibrary() {
    setShowMediaLibrary(true);
    setMediaError("");
    setExternalSearchError("");
    setAiImageError("");
    setLoadingMedia(true);

    try {
      const response = await fetch("/api/admin/media", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذر تحميل مكتبة الوسائط.");
      }

      setMediaImages(result.images ?? []);
    } catch (err) {
      setMediaError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء تحميل مكتبة الوسائط."
      );
    } finally {
      setLoadingMedia(false);
    }
  }

  // البحث في Wikimedia Commons
  async function searchExternalImages(
  event?: React.FormEvent<HTMLFormElement>,
  queryOverride?: string
  ) {
    event?.preventDefault();

    const query = (queryOverride ?? externalSearchQuery).trim();

    if (query.length < 2) {
      setExternalSearchError("اكتب كلمتين أو أكثر للبحث عن الصور.");
      return;
    }

    if (query.length > 150) {
      setExternalSearchError("عبارة البحث طويلة جداً.");
      return;
    }

    setSearchingExternalImages(true);
    setExternalSearchError("");
    setExternalSearchResults([]);

    try {
      const response = await fetch(
        `/api/admin/media/search?q=${encodeURIComponent(query)}&limit=12`,
        {
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذر البحث عن الصور.");
      }

      setExternalSearchResults(result.images ?? []);

      if (!result.images?.length) {
        setExternalSearchError(
          "لم نعثر على صور مطابقة. جرّب كلمات بحث أخرى."
        );
      }
    } catch (err) {
      setExternalSearchError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء البحث عن الصور."
      );
    } finally {
      setSearchingExternalImages(false);
    }
  }

  // البحث التلقائي عن صور تناسب موضوع الخبر
  async function searchImagesForArticle() {
    const headline = title.trim();
    const shortSummary = summary.trim();

    const query = [
      headline,
      shortSummary.slice(0, Math.max(0, 150 - headline.length - 1)),
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 150);

    if (query.length < 2) {
      setExternalSearchError("أضف عنوان الخبر أو ملخصه أولاً.");
      return;
    }

    setExternalSearchQuery(query);
    await searchExternalImages(undefined, query);
  }

  // حفظ الصورة الخارجية في مكتبة الوسائط ثم اختيارها للخبر

  async function saveExternalImage(image: MediaImage) {
    setSavingExternalImageId(image.id);
    setExternalSearchError("");

    try {
      const response = await fetch("/api/admin/media/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(image),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذر حفظ الصورة.");
      }

      const savedImage = result.image as MediaImage;

      setMediaImages((previous) => [
        savedImage,
        ...previous.filter((item) => item.id !== savedImage.id),
      ]);

      setImageUrl(savedImage.imageUrl);
      setSelectedImageDetails(savedImage);
      setShowMediaLibrary(false);
      setError("");

      setMessage(
        "تم حفظ الصورة في المكتبة واختيارها للخبر. احفظ التعديلات لربطها بالخبر."
      );
    } catch (err) {
      setExternalSearchError(
        err instanceof Error ? err.message : "تعذر حفظ الصورة."
      );
    } finally {
      setSavingExternalImageId("");
    }
  }

  // تجهيز وصف صورة توضيحية اعتماداً على موضوع الخبر
  function prepareAiImagePrompt() {
    const headline = title.trim();
    const shortSummary = summary.trim();
    const articleContent = content.trim().slice(0, 900);

    if (!headline && !shortSummary && !articleContent) {
      setAiImageError("أضف عنوان الخبر أو محتواه أولاً.");
      return;
    }

    const prompt = [
      "أنشئ رسماً توضيحياً تحريرياً احترافياً يصلح لصورة خبر في موقع إخباري.",
      "اجعل الصورة معبّرة عن الموضوع التالي دون الادعاء بأنها صورة فوتوغرافية توثّق حدثاً حقيقياً.",
      "استخدم تكويناً بصرياً واقعياً فنياً، وإضاءة متوازنة، وتفاصيل واضحة.",
      "لا تضف أي كتابة أو شعارات أو علامات مائية.",
      "لا تُنشئ أشخاصاً حقيقيين أو وجوهاً يمكن التعرف عليها.",
      "إذا كان الخبر عن حدث غير موثق بصرياً، استخدم رموزاً ومشهداً توضيحياً عاماً بدلاً من اختلاق تفاصيل الحدث.",
      "",
      "عنوان الخبر: " + headline,
      "ملخص الخبر: " + shortSummary,
      "معلومات إضافية من المحتوى: " + articleContent,
    ].join("\n");

    setAiImagePrompt(prompt.slice(0, 2000));
    setAiImageError("");
  }

  // إنشاء صورة جديدة بواسطة Gemini وحفظها في المكتبة
  async function generateAiImage(
    event?: React.FormEvent<HTMLFormElement>
  ) {
    event?.preventDefault();

    const prompt = aiImagePrompt.trim();

    if (prompt.length < 5) {
      setAiImageError("اكتب وصفاً واضحاً للصورة قبل البدء.");
      return;
    }

    if (prompt.length > 2000) {
      setAiImageError("وصف الصورة طويل جداً.");
      return;
    }

    setGeneratingAiImage(true);
    setAiImageError("");
    setMediaError("");

    try {
      const response = await fetch("/api/admin/media/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "تعذر إنشاء الصورة بالذكاء الاصطناعي."
        );
      }

      const asset = result.mediaAsset;

      if (!asset?.id || !asset?.imageUrl) {
        throw new Error("تم إنشاء الطلب لكن بيانات الصورة غير مكتملة.");
      }

      const generatedImage: MediaImage = {
        id: asset.id,
        name: "صورة مولّدة بالذكاء الاصطناعي",
        imageUrl: asset.imageUrl,
        origin: "AI_GENERATED",
        originalImageUrl: asset.originalImageUrl ?? null,
        sourcePageUrl: null,
        sourceName: asset.sourceName || "Google Gemini",
        creatorName: null,
        licenseName: null,
        licenseUrl: null,
        attributionText:
          asset.attributionText ||
          "صورة توضيحية مولّدة بالذكاء الاصطناعي.",
        altText:
          asset.altText || "صورة توضيحية مولّدة بالذكاء الاصطناعي",
        rightsVerified: false,
        verifiedAt: null,
        width: asset.width || 1200,
        height: asset.height || 675,
        size: asset.sizeBytes || 0,
        createdAt: asset.createdAt || new Date().toISOString(),
      };

      setMediaImages((previous) => [
        generatedImage,
        ...previous.filter((item) => item.id !== generatedImage.id),
      ]);

      setImageUrl(generatedImage.imageUrl);
      setSelectedImageDetails(generatedImage);
      setError("");
      setMessage(
        "تم إنشاء الصورة وحفظها في المكتبة واختيارها للخبر. احفظ التعديلات لربطها بالخبر."
      );
      setAiImagePrompt("");
    } catch (err) {
      setAiImageError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء إنشاء الصورة."
      );
    } finally {
      setGeneratingAiImage(false);
    }
  }

  async function openPosterStudio() {
    if (!title.trim() || !imageUrl) {
      setError("أدخل عنوان الخبر واختر صورة أولاً.");
      return;
    }

    let asset =
      selectedImageDetails?.imageUrl === imageUrl
        ? selectedImageDetails
        : mediaImages.find((item) => item.imageUrl === imageUrl);

    if (!asset) {
      try {
        const response = await fetch("/api/admin/media", {
          cache: "no-store",
        });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "تعذر تحميل مكتبة الوسائط.");
        }

        const images: MediaImage[] = result.images ?? [];
        setMediaImages(images);
        asset = images.find((item) => item.imageUrl === imageUrl);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "تعذر العثور على الصورة."
        );
        return;
      }
    }

    if (!asset?.id) {
      setError("هذه الصورة غير محفوظة في مكتبة الوسائط. احفظها في المكتبة أولاً.");
      return;
    }

    setPosterAssetId(asset.id);
    setError("");
    setShowPosterStudio(true);
  }
  function selectMediaImage(image: MediaImage) {
    setImageUrl(image.imageUrl);
    setSelectedImageDetails(image);
    setShowMediaLibrary(false);
    setError("");
    setMessage("تم اختيار الصورة. احفظ التعديلات لربطها بالخبر.");
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || uploadingImage) return;

    setSaving(true);
    setMessage("");
    setError("");

    const valuesToSave = { ...currentValues };

    const cleanKeywords = keywords
      .split(",")
      .map((keyword) => keyword.trim())
      .filter(Boolean);

    if (cleanKeywords.length > 20) {
      setError("يمكن إضافة 20 كلمة مفتاحية كحد أقصى.");
      setSaving(false);
      return;
    }

    if (cleanKeywords.some((keyword) => keyword.length > 80)) {
      setError("يجب ألا تتجاوز الكلمة المفتاحية الواحدة 80 حرفاً.");
      setSaving(false);
      return;
    }

    try {
      const response = await fetch(`/api/admin/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...valuesToSave,
          regionId: regionId || null,
          seoTitle: seoTitle.trim() || null,
          seoDescription: seoDescription.trim() || null,
          keywords: cleanKeywords,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذر حفظ التعديلات.");
      }

      setSavedValues(valuesToSave);

      const savedMediaAssetId = result.article?.mediaAssetId;

      setMessage(
        imageUrl && savedMediaAssetId
          ? "تم حفظ التعديلات وربط الصورة بالخبر بنجاح. لم يتم نشر الخبر."
          : imageUrl
            ? "تم حفظ التعديلات، لكن لم يُعثر على سجل صورة مرتبط. لم يتم نشر الخبر."
            : "تم حفظ التعديلات بنجاح. لم يتم نشر الخبر."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "حدث خطأ أثناء الحفظ."
      );
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const statusLabel: Record<string, string> = {
    DRAFT: "مسودة",
    PENDING: "بانتظار المراجعة",
    PUBLISHED: "منشور",
    SCHEDULED: "مجدول",
    REJECTED: "مرفوض",
  };

  return (
    <div dir="rtl" className="space-y-6">
      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-[#101C30]">
              مركز تحرير الأخبار
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              حرر الخبر وراجعه قبل اتخاذ قرار النشر.
            </p>
          </div>

          <span className="rounded-full bg-amber-100 px-4 py-2 text-sm font-bold text-amber-800">
            {statusLabel[article.status] || article.status}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-blue-200 pt-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            {hasUnsavedChanges ? (
              <>
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <span className="text-amber-800">
                  توجد تعديلات غير محفوظة
                </span>
              </>
            ) : (
              <>
                <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
                <span className="text-green-800">
                  جميع التعديلات محفوظة
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={goToPreview}
            className="rounded-xl border border-blue-300 bg-white px-4 py-2 text-sm font-bold text-blue-800 transition hover:bg-blue-100"
          >
            الانتقال إلى معاينة الخبر
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h3 className="text-lg font-black text-[#101C30]">
              المعلومات التحريرية
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              اكتب عنواناً واضحاً ودقيقاً يعكس مضمون الخبر.
            </p>
          </div>

          <div>
            <label className="mb-2 block font-bold">عنوان الخبر</label>
            <input
              required
              minLength={3}
              maxLength={250}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={fieldClass}
              placeholder="اكتب عنوان الخبر..."
            />
            <p className="mt-2 text-left text-xs text-slate-400" dir="ltr">
              {title.length} / 250
            </p>
          </div>

          <div>
            <label className="mb-2 block font-bold">ملخص الخبر</label>
            <textarea
              maxLength={2000}
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className={fieldClass}
              placeholder="اكتب ملخصاً مستقلاً وموجزاً..."
            />
            <p className="mt-2 text-left text-xs text-slate-400" dir="ltr">
              {summary.length} / 2000
            </p>
          </div>

          <div>
            <label className="mb-2 block font-bold">محتوى الخبر</label>
            <textarea
              required
              minLength={10}
              rows={14}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className={`${fieldClass} leading-8`}
              placeholder="اكتب المحتوى التحريري للخبر..."
            />
            <p className="mt-2 text-left text-xs text-slate-400" dir="ltr">
              {content.length} حرف
            </p>
          </div>
        </section>

        <section className="space-y-5 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm">
          <div>
            <h3 className="text-lg font-black text-[#101C30]">
              إعدادات محركات البحث SEO
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              جهّز بيانات تساعد محركات البحث على فهم الخبر وعرضه
              بصورة مناسبة. هذه الحقول لا تغيّر عنوان الخبر أو محتواه.
            </p>
          </div>

          <div>
            <label className="mb-2 block font-bold">عنوان SEO</label>
            <input
              maxLength={250}
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              className={fieldClass}
              placeholder="عنوان مناسب للظهور في نتائج البحث..."
            />
            <p className="mt-2 text-left text-xs text-slate-400" dir="ltr">
              {seoTitle.length} / 250
            </p>
          </div>

          <div>
            <label className="mb-2 block font-bold">وصف SEO</label>
            <textarea
              rows={3}
              maxLength={500}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className={fieldClass}
              placeholder="وصف مختصر ودقيق يوضح موضوع الخبر..."
            />
            <p className="mt-2 text-left text-xs text-slate-400" dir="ltr">
              {seoDescription.length} / 500
            </p>
          </div>

          <div>
            <label className="mb-2 block font-bold">
              الكلمات المفتاحية
            </label>
            <textarea
              rows={3}
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              className={fieldClass}
              placeholder="العراق، بغداد، الاقتصاد، الأخبار..."
            />
            <p className="mt-2 text-xs leading-6 text-slate-500">
              افصل بين الكلمات بفاصلة، وبحد أقصى 20 كلمة. لا تضف
              كلمات لا ترتبط فعلياً بمضمون الخبر.
            </p>
          </div>
        </section>

        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-lg font-black text-[#101C30]">
            إعدادات الخبر
          </h3>

          <div>
            <label className="mb-2 block font-bold">تصنيف الخبر</label>
            <select
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={fieldClass}
            >
              {categories.map((category) => (
                <option
                  key={category.id}
                  value={category.id}
                  disabled={
                    !category.isActive &&
                    category.id !== article.categoryId
                  }
                >
                  {category.name}
                  {!category.isActive ? " (تصنيف قديم)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block font-bold">
              المنطقة الجغرافية
            </label>
            <select
              value={regionId}
              onChange={(e) => setRegionId(e.target.value)}
              className={fieldClass}
            >
              <option value="">بدون تحديد منطقة</option>

              {regions.map((region) => (
                <option
                  key={region.id}
                  value={region.id}
                  disabled={
                    !region.isActive &&
                    region.id !== article.regionId
                  }
                >
                  {region.name}
                  {!region.isActive ? " (غير مفعّلة)" : ""}
                </option>
              ))}
            </select>

            <p className="mt-2 text-xs leading-6 text-slate-500">
              المنطقة الجغرافية مستقلة عن تصنيف الخبر. اختر العراق أو
              العالم العربي أو العالم بحسب نطاق الخبر.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block font-bold">صورة الخبر</label>

            <label className="block cursor-pointer rounded-xl border-2 border-dashed border-blue-300 bg-blue-50 p-5 text-center transition hover:bg-blue-100">
              <span className="block font-bold text-blue-800">
                {uploadingImage
                  ? "جارٍ رفع الصورة..."
                  : "اختيار صورة من الكمبيوتر"}
              </span>
              <span className="mt-2 block text-xs text-slate-600">
                JPEG أو PNG أو WebP — بحد أقصى 5 ميغابايت
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageUpload}
                disabled={uploadingImage || saving}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={openMediaLibrary}
              disabled={uploadingImage || saving}
              className="w-full rounded-xl border border-blue-300 bg-white px-5 py-3 font-bold text-blue-800 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ▧ فتح استوديو الصور ومكتبة الوسائط
            </button>
            <button
              type="button"
              onClick={openPosterStudio}
              disabled={uploadingImage || saving || !imageUrl}
              className="mt-3 w-full rounded-xl border border-purple-300 bg-purple-50 px-5 py-3 font-bold text-purple-800 transition hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              تصميم بوستر للخبر
            </button>

            <div>
              <label className="mb-2 block text-sm font-bold">
                أو أدخل رابط صورة خارجية
              </label>
              <input
                type="text"
                dir="ltr"
                value={imageUrl}
                onChange={(e) => { setImageUrl(e.target.value); setSelectedImageDetails(null); }}
                placeholder="https://example.com/image.jpg"
                className={fieldClass}
              />
            </div>

            {imageUrl && (
              <div className="space-y-2">
                <p className="text-sm font-bold text-slate-700">
                  معاينة الصورة المختارة
                </p>
                <img
                  src={imageUrl}
                  alt="معاينة صورة الخبر"
                  className="max-h-72 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                />
    {selectedImageDetails && selectedImageDetails.imageUrl === imageUrl && (
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm leading-7">
        <p className="mb-2 font-bold text-slate-800">بيانات المصدر وحقوق الصورة</p>

        {selectedImageDetails.sourceName && (
          <p><span className="font-semibold">المصدر:</span> {selectedImageDetails.sourceName}</p>
        )}

        {selectedImageDetails.creatorName && (
          <p><span className="font-semibold">المصوّر:</span> {selectedImageDetails.creatorName}</p>
        )}

        {selectedImageDetails.licenseName && (
          <p><span className="font-semibold">الترخيص:</span> {selectedImageDetails.licenseName}</p>
        )}

        <p className={selectedImageDetails.rightsVerified ? "font-semibold text-green-700" : "font-semibold text-amber-700"}>
          {selectedImageDetails.rightsVerified
            ? "تم التحقق من حقوق الاستخدام"
            : "حقوق الاستخدام لم يتم التحقق منها"}
        </p>

        {selectedImageDetails.sourcePageUrl && (
          <p>
            <a href={selectedImageDetails.sourcePageUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
              مراجعة صفحة الصورة الأصلية
            </a>
          </p>
        )}

        {selectedImageDetails.licenseUrl && (
          <p>
            <a href={selectedImageDetails.licenseUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
              تفاصيل الترخيص
            </a>
          </p>
        )}

        {selectedImageDetails.attributionText && (
          <p className="mt-2 text-slate-600">
            <span className="font-semibold">النسبة المطلوبة:</span> {selectedImageDetails.attributionText}
          </p>
        )}

        {!selectedImageDetails.rightsVerified && (
          <p className="mt-2 text-amber-700">
            راجع شروط الترخيص وحقوق الاستخدام قبل نشر الخبر.
          </p>
        )}
      </div>
    )}
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl("");
        setSelectedImageDetails(null);
                    setMessage(
                      "تمت إزالة الصورة. احفظ التعديلات لتأكيد الإزالة."
                    );
                  }}
                  className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
                >
                  إزالة الصورة
                </button>
              </div>
            )}

            <p className="text-xs leading-6 text-slate-500">
              استخدم صورة تملك حق استخدامها أو مرخصة للنشر.
              بعد اختيار الصورة اضغط حفظ التعديلات لربطها بالخبر.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <h3 className="mb-3 font-black text-[#101C30]">
            معلومات المصدر
          </h3>

          <p className="text-sm leading-7">
            <strong>المصدر:</strong> {article.sourceName}
          </p>

          <p className="text-sm leading-7">
            <strong>حالة الخبر:</strong>{" "}
            {statusLabel[article.status] || article.status}
          </p>

          {article.originalUrl && (
            <p className="mt-2 break-all text-sm leading-7">
              <strong>الرابط الأصلي:</strong>{" "}
              <a
                href={article.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-700 underline"
              >
                فتح المصدر الأصلي
              </a>
            </p>
          )}
        </section>

        <section
          ref={previewRef}
          className="scroll-mt-6 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm"
        >
          <div className="border-b border-slate-200 bg-slate-50 p-5">
            <h3 className="font-black text-[#101C30]">معاينة الخبر</h3>
            <p className="mt-1 text-xs text-slate-500">
              تتحدث المعاينة مباشرة مع كل تعديل تجريه.
            </p>
          </div>

          <div className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-blue-100 px-3 py-1 font-bold text-blue-800">
                {selectedCategory?.name || "دون تصنيف"}
              </span>

              {selectedRegion && (
                <span className="rounded-full bg-purple-100 px-3 py-1 font-bold text-purple-800">
                  {selectedRegion.name}
                </span>
              )}

              <span className="rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-800">
                معاينة تحريرية
              </span>
            </div>

            {imageUrl && (
              <div className="space-y-2">
                <img
                  src={imageUrl}
                  alt="صورة الخبر"
                  className="max-h-80 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                />
                <p dir="ltr" className="break-all text-xs text-blue-700">
                  {imageUrl}
                </p>
              </div>
            )}

            <h2 className="text-2xl font-black leading-relaxed text-[#101C30]">
              {title || "عنوان الخبر سيظهر هنا"}
            </h2>

            <p className="border-r-4 border-blue-600 pr-4 text-base leading-8 text-slate-600">
              {summary || "سيظهر ملخص الخبر هنا بعد كتابته."}
            </p>

            <div className="whitespace-pre-wrap break-words text-base leading-9 text-slate-700">
              {content || "سيظهر محتوى الخبر هنا بعد كتابته."}
            </div>
          </div>
        </section>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
          <strong>تنبيه تحريري:</strong>
          <p>
            تحقق من صحة المعلومات والأسماء والتواريخ، واكتب صياغة
            تحريرية مستقلة. لا تنشر نصوص المصادر كاملة دون إذن.
            حفظ التعديلات لا يعني نشر الخبر.
          </p>
        </div>

        {message && (
          <p
            role="status"
            className="rounded-xl border border-green-200 bg-green-50 p-3 text-green-800"
          >
            {message}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-800"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || uploadingImage || !hasUnsavedChanges}
          className="w-full rounded-xl bg-blue-700 p-4 font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploadingImage
            ? "انتظر اكتمال رفع الصورة..."
            : saving
              ? "جارٍ حفظ التعديلات..."
              : hasUnsavedChanges
                ? "حفظ التعديلات"
                : "لا توجد تعديلات للحفظ"}
        </button>
      </form>

      {showMediaLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6"
          onClick={() => {
            if (!generatingAiImage) setShowMediaLibrary(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="media-picker-title"
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="media-picker-title"
                  className="text-xl font-bold text-slate-900"
                >
                  استوديو الصور ومكتبة الوسائط
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  أنشئ صورة جديدة أو ابحث عن صورة خارجية أو اختر صورة محفوظة.
                </p>
              </div>

              <button
                type="button"
                disabled={generatingAiImage}
                onClick={() => setShowMediaLibrary(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 font-bold hover:bg-slate-50 disabled:opacity-50"
              >
                إغلاق
              </button>
            </div>

            {/* إنشاء الصور بالذكاء الاصطناعي */}
            <section className="mb-7 rounded-2xl border border-purple-200 bg-purple-50 p-4 sm:p-5">
              <div className="mb-4">
                <h3 className="font-black text-slate-900">
                  إنشاء صورة بالذكاء الاصطناعي
                </h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  اكتب وصف الصورة التي تريدها، وسيتم إنشاؤها وحفظها
                  تلقائياً في مكتبة الوسائط.
                </p>
              </div>

              <button
                type="button"
                onClick={prepareAiImagePrompt}
                disabled={generatingAiImage}
                className="mb-3 w-full rounded-xl border border-purple-300 bg-white px-4 py-3 font-bold text-purple-800 transition hover:bg-purple-100 disabled:opacity-50"
              >
                جهّز وصف الصورة تلقائياً من الخبر
              </button>

              <form onSubmit={generateAiImage} className="space-y-3">
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={aiImagePrompt}
                  onChange={(event) =>
                    setAiImagePrompt(event.target.value)
                  }
                  disabled={generatingAiImage}
                  placeholder="مثال: رسم توضيحي تحريري لمدينة بغداد ونهر دجلة وقت الغروب، بأسلوب واقعي فني، دون نصوص أو شعارات..."
                  className="w-full rounded-xl border border-purple-200 bg-white p-3 text-slate-900 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100 disabled:opacity-60"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    {aiImagePrompt.length} / 2000
                  </span>

                  <button
                    type="submit"
                    disabled={
                      generatingAiImage ||
                      aiImagePrompt.trim().length < 5
                    }
                    className="rounded-xl bg-purple-700 px-6 py-3 font-bold text-white transition hover:bg-purple-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {generatingAiImage
                      ? "جارٍ إنشاء الصورة وحفظها..."
                      : "إنشاء الصورة"}
                  </button>
                </div>
              </form>

              {generatingAiImage && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-purple-200 bg-white p-4 text-center text-sm text-purple-800"
                >
                  قد يستغرق إنشاء الصورة بعض الوقت. يرجى عدم إغلاق النافذة.
                </div>
              )}

              {aiImageError && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {aiImageError}
                </p>
              )}

              <p className="mt-4 text-xs leading-6 text-slate-500">
                الصور الناتجة توضيحية ومولّدة بالذكاء الاصطناعي،
                ولا تُعدّ توثيقاً فوتوغرافياً لحدث حقيقي.
              </p>
            </section>

            {/* البحث الخارجي */}
            <section className="mb-7 rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:p-5">
              <div className="mb-4">
                <h3 className="font-black text-slate-900">
                  البحث عن صور من Wikimedia Commons
                </h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  اكتب موضوع الخبر أو اسم المكان أو الحدث للعثور على صور
                  مع بيانات المصوّر والترخيص.
                </p>
              </div>

              <button
                type="button"
                onClick={searchImagesForArticle}
                disabled={searchingExternalImages || !title.trim()}
                className="mb-3 w-full rounded-xl border border-blue-300 bg-white px-4 py-3 font-bold text-blue-800 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {searchingExternalImages
                  ? "جارٍ البحث..."
                  : "اعثر على صور مناسبة لهذا الخبر تلقائياً"}
              </button>

              <form
                onSubmit={searchExternalImages}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <input
                  type="search"
                  value={externalSearchQuery}
                  onChange={(event) =>
                    setExternalSearchQuery(event.target.value)
                  }
                  maxLength={150}
                  placeholder="مثال: Baghdad, Iraq أو Tigris river"
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />

                <button
                  type="submit"
                  disabled={searchingExternalImages}
                  className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {searchingExternalImages
                    ? "جارٍ البحث..."
                    : "ابحث عن الصور"}
                </button>
              </form>

              {externalSearchError && (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
                >
                  {externalSearchError}
                </p>
              )}

              {searchingExternalImages && (
                <p className="py-8 text-center text-sm text-slate-600">
                  جارٍ البحث عن الصور...
                </p>
              )}

              {externalSearchResults.length > 0 && (
                <div className="mt-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-800">
                      نتائج البحث
                    </h4>
                    <span className="text-xs text-slate-500">
                      {externalSearchResults.length} صورة
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {externalSearchResults.map((image) => (
                      <article
                        key={image.id}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                      >
                        <img
                          src={image.imageUrl}
                          alt={image.altText || image.name}
                          loading="lazy"
                          className="aspect-video w-full bg-slate-100 object-cover"
                        />

                        <div className="space-y-2 p-3">
                          <p className="break-words text-sm font-bold text-slate-800">
                            {image.name}
                          </p>

                          <p className="text-xs text-slate-500">
                            الأبعاد: {image.width} × {image.height}
                          </p>

                          <p className="text-xs text-slate-600">
                            المصوّر أو المنشئ:{" "}
                            {image.creatorName || "غير محدد"}
                          </p>

                          {image.creatorProfileUrl && (
                            <a
                              href={image.creatorProfileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block text-xs text-blue-700 underline"
                            >
                              زيارة حساب المصوّر
                            </a>
                          )}

                          <p className="text-xs text-slate-600">
                            الترخيص: {image.licenseName || "غير محدد"}
                          </p>

                          <p className="text-xs font-bold text-amber-700">
                            يلزم مراجعة شروط الاستخدام قبل النشر
                          </p>

                          {image.sourcePageUrl && (
                            <a
                              href={image.sourcePageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block text-xs text-blue-700 underline"
                            >
                              مراجعة صفحة الصورة الأصلية
                            </a>
                          )}

                          {image.licenseUrl && (
                            <a
                              href={image.licenseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block text-xs text-blue-700 underline"
                            >
                              قراءة شروط الترخيص
                            </a>
                          )}

                          {image.attributionText && (
                            <p className="break-words text-xs leading-5 text-slate-500">
                              بيانات النسبة: {image.attributionText}
                            </p>
                          )}

                          <button
                            type="button"
                            onClick={() => saveExternalImage(image)}
                            disabled={
                              savingExternalImageId !== "" ||
                              !image.licenseName ||
                              !image.licenseUrl
                            }
                            className="w-full rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {savingExternalImageId === image.id
                              ? "جارٍ حفظ الصورة..."
                              : "حفظ الصورة واختيارها"}
                          </button>

                          {(!image.licenseName || !image.licenseUrl) && (
                            <p className="text-xs leading-5 text-red-700">
                              لا يمكن حفظ هذه النتيجة من هنا لغياب بيانات
                              الترخيص الكافية. راجع صفحة المصدر أولاً.
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <div className="mb-4 border-t border-slate-200 pt-5">
              <h3 className="font-black text-slate-900">
                الصور المحفوظة في مكتبتك
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                اختر صورة سبق رفعها أو حفظها في مكتبة الوسائط.
              </p>
            </div>

            {loadingMedia ? (
              <p className="py-12 text-center text-slate-600">
                جارٍ تحميل الصور...
              </p>
            ) : mediaError ? (
              <div
                role="alert"
                className="rounded-xl bg-red-50 p-4 text-center text-red-700"
              >
                {mediaError}
              </div>
            ) : mediaImages.length === 0 ? (
              <p className="py-12 text-center text-slate-500">
                لا توجد صور محفوظة في المكتبة حالياً.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {mediaImages.map((image) => (
                  <div
                    key={image.id}
                    className="overflow-hidden rounded-xl border border-slate-200 text-right transition hover:border-blue-500"
                  >
                    <img
                      src={image.imageUrl}
                      alt={image.altText || "صورة من مكتبة الوسائط"}
                      loading="lazy"
                      className="aspect-video w-full bg-slate-100 object-cover"
                    />

                    <div className="space-y-2 p-3">
                      <p className="truncate text-xs font-bold text-slate-700">
                        {image.name}
                      </p>

                      <p className="text-xs text-slate-500">
                        {image.width} × {image.height}
                      </p>

                      <p className="text-xs font-bold text-indigo-700">
                        {image.origin === "UPLOAD"
                          ? "صورة مرفوعة"
                          : image.origin === "EXTERNAL"
                            ? "صورة من مصدر خارجي"
                            : "صورة مولّدة بالذكاء الاصطناعي"}
                      </p>

                      {image.sourceName && (
                        <p className="text-xs text-slate-600">
                          المصدر: {image.sourceName}
                        </p>
                      )}

                      {image.creatorName && (
                        <p className="text-xs text-slate-600">
                          المصوّر: {image.creatorName}
                        </p>
                      )}

                      {image.creatorProfileUrl && (
                        <a
                          href={image.creatorProfileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-xs text-blue-700 underline"
                        >
                          زيارة حساب المصوّر
                        </a>
                      )}

                      {image.licenseName && (
                        <p className="text-xs text-slate-600">
                          الترخيص: {image.licenseName}
                        </p>
                      )}

                      <p
                        className={`text-xs font-bold ${
                          image.rightsVerified
                            ? "text-green-700"
                            : "text-amber-700"
                        }`}
                      >
                        {image.rightsVerified
                          ? "تم التحقق من حقوق الاستخدام"
                          : "حقوق الاستخدام لم يتم التحقق منها"}
                      </p>

                      {image.sourcePageUrl && (
                        <a
                          href={image.sourcePageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-xs text-blue-700 underline"
                        >
                          زيارة مصدر الصورة
                        </a>
                      )}

                      {image.licenseUrl && (
                        <a
                          href={image.licenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-xs text-blue-700 underline"
                        >
                          تفاصيل الترخيص
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => selectMediaImage(image)}
                        className="w-full rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white transition hover:bg-blue-800"
                      >
                        اختيار هذه الصورة
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 border-t border-slate-200 pt-4 text-left">
              <button
                type="button"
                disabled={generatingAiImage}
                onClick={() => setShowMediaLibrary(false)}
                className="rounded-xl border border-slate-300 px-5 py-2 font-bold hover:bg-slate-50 disabled:opacity-50"
              >
                إلغاء
              </button>
            </div>
          </section>
        </div>
      )}
         {showPosterStudio && imageUrl && (
        <PosterStudio
          title={title}
          imageUrl={imageUrl}
          mediaAssetId={posterAssetId}
          onClose={() => setShowPosterStudio(false)}
          onSaved={(newImageUrl) => {
            setImageUrl(newImageUrl);
            setSelectedImageDetails(null);
            setShowPosterStudio(false);
            setError("");
            setMessage("تم حفظ البوستر واختياره لصورة الخبر. اضغط «حفظ التعديلات» لتثبيته على الخبر.");
          }}
        />
      )}    </div>
  );
}
