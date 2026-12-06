
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type CategoryOption = {
  id: string;
  name: string;
};

type RegionOption = {
  id: string;
  name: string;
};

type MediaImage = {
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  size: number;
  createdAt: string;
};

export default function NewArticleForm({
  categories,
  regions,
}: {
  categories: CategoryOption[];
  regions: RegionOption[];
}) {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [regionId, setRegionId] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [showMediaLibrary, setShowMediaLibrary] = useState(false);
  const [mediaImages, setMediaImages] = useState<MediaImage[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState("");

  async function handleImageUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];

    if (!file) return;

    setError("");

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
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء رفع الصورة."
      );
    } finally {
      setUploadingImage(false);
      input.value = "";
    }
  }

  async function openMediaLibrary() {
    setShowMediaLibrary(true);
    setMediaError("");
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

  function selectMediaImage(image: MediaImage) {
    setImageUrl(image.imageUrl);
    setShowMediaLibrary(false);
    setError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (saving || uploadingImage) return;

    setSaving(true);

    try {
      const response = await fetch("/api/admin/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary,
          content,
          categoryId,
          regionId: regionId || null,
          imageUrl: imageUrl.trim() || null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "تعذر حفظ الخبر.");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("تعذر الاتصال بالخادم. تحقق من تشغيل الموقع.");
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-8"
      >
        <div>
          <label htmlFor="title" className="font-bold">
            عنوان الخبر
          </label>
          <input
            id="title"
            required
            minLength={3}
            maxLength={250}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={fieldClass}
            placeholder="اكتب عنوان الخبر..."
          />
        </div>

        <div>
          <label htmlFor="summary" className="font-bold">
            ملخص الخبر
          </label>
          <textarea
            id="summary"
            rows={3}
            maxLength={2000}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            className={fieldClass}
            placeholder="ملخص مختصر يظهر مع الخبر..."
          />
        </div>

        <div>
          <label htmlFor="content" className="font-bold">
            محتوى الخبر
          </label>
          <textarea
            id="content"
            required
            minLength={10}
            maxLength={100000}
            rows={12}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            className={fieldClass}
            placeholder="اكتب تفاصيل الخبر هنا..."
          />
        </div>

        <div>
          <label htmlFor="category" className="font-bold">
            القسم التحريري
          </label>
          <select
            id="category"
            required
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className={fieldClass}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="region" className="font-bold">
            المنطقة الجغرافية
          </label>
          <select
            id="region"
            value={regionId}
            onChange={(event) => setRegionId(event.target.value)}
            className={fieldClass}
          >
            <option value="">بدون تحديد منطقة</option>
            {regions.map((region) => (
              <option key={region.id} value={region.id}>
                {region.name}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs leading-6 text-slate-500">
            اختر العراق أو العالم العربي أو العالم بحسب موقع الحدث.
            هذا التصنيف مستقل عن القسم التحريري.
          </p>
        </div>

        <div className="space-y-3">
          <label className="block font-bold">
            صورة الخبر
          </label>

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
            ▧ اختيار صورة من مكتبة الوسائط
          </button>

          <div>
            <label htmlFor="imageUrl" className="mb-2 block text-sm font-bold">
              أو أدخل رابط صورة خارجية
            </label>

            <input
              id="imageUrl"
              type="url"
              dir="ltr"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              className={fieldClass}
              placeholder="https://example.com/image.jpg"
            />

            <p className="mt-2 text-xs text-slate-500">
              يجب أن يكون رابط الصورة آمناً ويبدأ بـ HTTPS.
            </p>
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

              <button
                type="button"
                onClick={() => setImageUrl("")}
                className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
              >
                إزالة الصورة
              </button>
            </div>
          )}

          <p className="text-xs leading-6 text-slate-500">
            استخدم صورة تملك حق استخدامها أو مرخصة للنشر.
            ستُربط الصورة بالخبر عند حفظه كمسودة.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving || uploadingImage || !categoryId}
            className="rounded-xl bg-[#101C30] px-6 py-3 font-bold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploadingImage
              ? "انتظر اكتمال رفع الصورة..."
              : saving
                ? "جارٍ حفظ المسودة..."
                : "حفظ الخبر كمسودة"}
          </button>

          <button
            type="button"
            onClick={() => router.push("/admin")}
            className="rounded-xl border border-slate-300 px-6 py-3 font-bold"
          >
            إلغاء
          </button>
        </div>

        <p className="text-xs text-slate-500">
          لن يظهر الخبر للزوار؛ سيُحفظ كمسودة فقط.
        </p>
      </form>

      {showMediaLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6"
          onClick={() => setShowMediaLibrary(false)}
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
                  اختيار صورة من مكتبة الوسائط
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  اختر صورة لاستخدامها في الخبر.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowMediaLibrary(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 font-bold hover:bg-slate-50"
              >
                إغلاق
              </button>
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
                لا توجد صور في المكتبة حالياً.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {mediaImages.map((image) => (
                  <button
                    key={image.name}
                    type="button"
                    onClick={() => selectMediaImage(image)}
                    className="overflow-hidden rounded-xl border border-slate-200 text-right transition hover:border-blue-500 hover:ring-2 hover:ring-blue-100"
                  >
                    <img
                      src={image.imageUrl}
                      alt="صورة من مكتبة الوسائط"
                      loading="lazy"
                      className="aspect-video w-full bg-slate-100 object-cover"
                    />
                    <span className="block p-3">
                      <span className="block truncate text-xs font-bold text-slate-700">
                        {image.name}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {image.width} × {image.height}
                      </span>
                      <span className="mt-2 block text-center text-sm font-bold text-blue-700">
                        اختيار هذه الصورة
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-6 border-t border-slate-200 pt-4 text-left">
              <button
                type="button"
                onClick={() => setShowMediaLibrary(false)}
                className="rounded-xl border border-slate-300 px-5 py-2 font-bold hover:bg-slate-50"
              >
                إلغاء
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
