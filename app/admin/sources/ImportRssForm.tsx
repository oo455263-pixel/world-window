
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Source = {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
};

type Category = {
  id: string;
  name: string;
};

type PreviewItem = {
  title: string;
  link: string | null;
  summary: string;
  imageUrl: string | null;
  publishedAt: string | null;
  eligible: boolean;
  duplicate: boolean;
};

type PreviewResult = {
  success: boolean;
  source: string;
  fetched: number;
  preview: PreviewItem[];
  message: string;
};

type ImportResult = {
  success: boolean;
  selected: number;
  imported: number;
  skipped: number;
  failed: number;
  message: string;
};

export default function ImportRssForm({
  sources,
  categories,
}: {
  sources: Source[];
  categories: Category[];
}) {
  const router = useRouter();

  const [sourceId, setSourceId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [selectedLinks, setSelectedLinks] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [importResult, setImportResult] =
    useState<ImportResult | null>(null);

  const availableSources = sources.filter(
    (source) => source.type === "RSS" && source.isActive,
  );

  async function previewNews() {
    if (!sourceId) {
      setError("يرجى اختيار مصدر الأخبار.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    setImportResult(null);
    setItems([]);
    setSelectedLinks([]);

    try {
      const response = await fetch(
        `/api/admin/sources/${encodeURIComponent(sourceId)}/preview`,
        { method: "POST" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذرت معاينة الأخبار.");
      }

      const data = result as PreviewResult;

      setItems(data.preview || []);
      setSelectedLinks(
        (data.preview || [])
          .filter((item) => item.eligible && !item.duplicate && item.link)
          .map((item) => item.link as string),
      );

      setNotice(
        `تم جلب ${data.fetched} خبراً. المعروض هنا أول 10 أخبار فقط.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "حدث خطأ غير متوقع.",
      );
    } finally {
      setLoading(false);
    }
  }

  function toggleSelection(link: string) {
    setSelectedLinks((current) =>
      current.includes(link)
        ? current.filter((item) => item !== link)
        : [...current, link],
    );
  }

  function toggleAll() {
    const available = items
      .filter((item) => item.eligible && !item.duplicate && item.link)
      .map((item) => item.link as string);

    if (available.every((link) => selectedLinks.includes(link))) {
      setSelectedLinks([]);
    } else {
      setSelectedLinks(available);
    }
  }

  async function importSelected() {
    if (!sourceId || !categoryId) {
      setError("يرجى اختيار المصدر والتصنيف.");
      return;
    }

    if (selectedLinks.length === 0) {
      setError("اختر خبراً واحداً على الأقل.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    setImportResult(null);

    try {
      const response = await fetch(
        `/api/admin/sources/${encodeURIComponent(sourceId)}/import`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            categoryId,
            selectedLinks,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذر حفظ الأخبار.");
      }

      const data = result as ImportResult;

      setImportResult(data);
      setSelectedLinks([]);
      setNotice(data.message);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "حدث خطأ غير متوقع.",
      );
    } finally {
      setSaving(false);
    }
  }

  const selectableItems = items.filter(
    (item) => item.eligible && !item.duplicate && item.link,
  );

  return (
    <section className="mb-6 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-xl font-black text-[#101C30]">
          استيراد الأخبار من RSS
        </h2>

        <p className="mt-2 text-sm text-slate-500">
          عاين الأخبار أولاً، ثم اختر ما تريد حفظه كمسودات.
          لن يتم نشر أي خبر تلقائياً.
        </p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-700">
            مصدر الأخبار
          </label>

          <select
            value={sourceId}
            onChange={(event) => {
              setSourceId(event.target.value);
              setItems([]);
              setSelectedLinks([]);
              setError("");
              setNotice("");
              setImportResult(null);
            }}
            disabled={loading || saving}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
          >
            <option value="">اختر المصدر</option>

            {availableSources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>

          {availableSources.length === 0 && (
            <p className="mt-2 text-xs text-amber-700">
              لا توجد مصادر RSS مفعلة حالياً.
            </p>
          )}
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold text-slate-700">
            تصنيف الأخبار
          </label>

          <select
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            disabled={saving}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
          >
            <option value="">اختر التصنيف</option>

            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        type="button"
        onClick={previewNews}
        disabled={!sourceId || loading || saving}
        className="mt-5 rounded-xl bg-blue-700 px-6 py-3 font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "جارٍ جلب الأخبار..." : "معاينة الأخبار"}
      </button>

      {error && (
        <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {notice && (
        <p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
          {notice}
        </p>
      )}

      {importResult && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <h3 className="font-black text-emerald-900">
            تقرير الاستيراد
          </h3>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-600">المختارة</p>
              <p className="text-2xl font-black">
                {importResult.selected}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-600">المستوردة</p>
              <p className="text-2xl font-black text-emerald-700">
                {importResult.imported}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-600">المتجاوزة</p>
              <p className="text-2xl font-black">
                {importResult.skipped}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-600">الأخطاء</p>
              <p className="text-2xl font-black text-red-700">
                {importResult.failed}
              </p>
            </div>
          </div>

          <p className="mt-3 text-sm font-bold text-emerald-800">
            جميع الأخبار المستوردة محفوظة كمسودات.
          </p>
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-black text-[#101C30]">
                معاينة الأخبار
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                اختر الأخبار التي تريد حفظها. المكرر غير قابل للاختيار.
              </p>
            </div>

            <button
              type="button"
              onClick={toggleAll}
              className="text-sm font-bold text-blue-700 hover:text-blue-900"
            >
              تحديد الكل / إلغاء التحديد
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {items.map((item, index) => {
              const checked =
                item.link !== null &&
                selectedLinks.includes(item.link);

              return (
                <article
                  key={`${item.link || item.title}-${index}`}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={
                        !item.eligible ||
                        item.duplicate ||
                        !item.link ||
                        saving
                      }
                      onChange={() => {
                        if (item.link) toggleSelection(item.link);
                      }}
                      className="mt-1 h-5 w-5 accent-blue-700"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold leading-7 text-[#101C30]">
                          {item.title}
                        </h4>

                        {item.duplicate && (
                          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                            مستورد سابقاً
                          </span>
                        )}

                        {!item.eligible && (
                          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                            رابط غير صالح
                          </span>
                        )}
                      </div>

                      {item.summary && (
                        <p className="mt-2 text-sm leading-7 text-slate-600">
                          {item.summary}
                        </p>
                      )}

                      {item.publishedAt && (
                        <p className="mt-2 text-xs text-slate-400">
                          تاريخ المصدر:{" "}
                          {new Date(item.publishedAt).toLocaleString("ar-IQ")}
                        </p>
                      )}

                      {item.link && (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          dir="ltr"
                          className="mt-2 block break-all text-left text-xs text-blue-700 underline"
                        >
                          فتح الخبر الأصلي
                        </a>
                      )}
                    </div>

                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="hidden h-20 w-28 rounded-lg object-cover sm:block"
                      />
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
            <p className="text-sm font-bold text-slate-600">
              تم اختيار {selectedLinks.length} من{" "}
              {selectableItems.length} أخبار متاحة.
            </p>

            <button
              type="button"
              onClick={importSelected}
              disabled={
                saving ||
                loading ||
                selectedLinks.length === 0 ||
                !categoryId
              }
              className="rounded-xl bg-emerald-700 px-6 py-3 font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "جارٍ حفظ المسودات..."
                : "تأكيد حفظ الأخبار المختارة"}
            </button>
          </div>

          {!categoryId && (
            <p className="mt-2 text-xs text-amber-700">
              اختر تصنيفاً قبل تأكيد الحفظ.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
