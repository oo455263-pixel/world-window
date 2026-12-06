
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type MediaImage = {
  id: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  size: number;
  createdAt: string;
  originalImageUrl?: string | null;
};

type EditResult = {
  imageUrl: string;
  mediaAsset: MediaImage;
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function MediaLibrary() {
  const [images, setImages] = useState<MediaImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedImage, setCopiedImage] = useState("");

  const [selectedImage, setSelectedImage] =
    useState<MediaImage | null>(null);
  const [editPrompt, setEditPrompt] = useState("");
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");
  const [editResult, setEditResult] =
    useState<EditResult | null>(null);

  const [posterImage, setPosterImage] = useState<MediaImage | null>(null);
  const [posterTitle, setPosterTitle] = useState("");
  const [posterTemplate, setPosterTemplate] = useState<"editorial" | "breaking" | "report" | "digital">("editorial");
  const [posterBlur, setPosterBlur] = useState(8);
  const [posterHeadlineColor, setPosterHeadlineColor] = useState("#ffffff");
  const [posterHeadlineSize, setPosterHeadlineSize] = useState(48);
  const [posterHeadlinePosition, setPosterHeadlinePosition] = useState(500);
  const [posterOverlayOpacity, setPosterOverlayOpacity] = useState(0.30);
  const [posterSaving, setPosterSaving] = useState(false);
  const [posterError, setPosterError] = useState("");
  const [posterSavedUrl, setPosterSavedUrl] = useState("");
  const posterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadImages = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/media", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "تعذر تحميل الصور.");
      }

      setImages(result.images ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "تعذر تحميل مكتبة الوسائط.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadImages();
  }, [loadImages]);

  async function copyImageUrl(imageUrl: string) {
    try {
      const fullUrl = window.location.origin + imageUrl;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedImage(imageUrl);

      window.setTimeout(() => {
        setCopiedImage((current) =>
          current === imageUrl ? "" : current,
        );
      }, 2000);
    } catch {
      setError(
        "تعذر نسخ رابط الصورة. تحقق من صلاحية الحافظة في المتصفح.",
      );
    }
  }

  function openEditor(image: MediaImage) {
    setSelectedImage(image);
    setEditPrompt("");
    setEditError("");
    setEditResult(null);
  }

  function closeEditor() {
    if (editing) return;

    setSelectedImage(null);
    setEditPrompt("");
    setEditError("");
    setEditResult(null);
  }

  async function editImage() {
    if (!selectedImage || !editPrompt.trim()) {
      setEditError("اكتب وصف التعديل أولاً.");
      return;
    }

    if (editPrompt.trim().length > 2000) {
      setEditError("وصف التعديل أطول من الحد المسموح.");
      return;
    }

    setEditing(true);
    setEditError("");
    setEditResult(null);

    try {
      const response = await fetch("/api/admin/media/edit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mediaAssetId: selectedImage.id,
          prompt: editPrompt.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "تعذر تعديل الصورة.",
        );
      }

      if (!result.imageUrl || !result.mediaAsset) {
        throw new Error("لم تصل نتيجة صورة صالحة من الخادم.");
      }

      setEditResult({
        imageUrl: result.imageUrl,
        mediaAsset: result.mediaAsset,
      });

      await loadImages();
    } catch (err) {
      setEditError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء تعديل الصورة.",
      );
    } finally {
      setEditing(false);
    }
  }

  useEffect(() => {
    if (!posterImage) return;

    const canvas = posterCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const width = 1200;
    const height = 675;
    canvas.width = width;
    canvas.height = height;

    const img = new Image();

    img.onload = () => {
      const scale = Math.max(width / img.width, height / img.height);
      const sourceWidth = width / scale;
      const sourceHeight = height / scale;
      const sourceX = (img.width - sourceWidth) / 2;
      const sourceY = (img.height - sourceHeight) / 2;

      context.clearRect(0, 0, width, height);
      context.drawImage(
        img,
        sourceX, sourceY, sourceWidth, sourceHeight,
        0, 0, width, height,
      );

      const accent =
        posterTemplate === "breaking" ? "#e11d48" :
        posterTemplate === "report" ? "#d6ad60" :
        posterTemplate === "digital" ? "#38bdf8" : "#e2e8f0";

      if (posterBlur > 0) {
        const blurLayer = document.createElement("canvas");
        blurLayer.width = width;
        blurLayer.height = height;
        const blurContext = blurLayer.getContext("2d");

        if (blurContext) {
          blurContext.filter = `blur(${posterBlur}px)`;
          blurContext.drawImage(
            img,
            sourceX, sourceY, sourceWidth, sourceHeight,
            0, 0, width, height,
          );
          blurContext.filter = "none";

          context.save();
          context.beginPath();
          context.roundRect(35, 340, 1130, 285, 24);
          context.clip();
          context.drawImage(blurLayer, 0, 0);
          context.fillStyle = `rgba(5,12,25,${posterOverlayOpacity})`;
          context.fillRect(35, 340, 1130, 285);
          context.restore();
        }
      }

      const gradient = context.createLinearGradient(0, 260, 0, 675);
      gradient.addColorStop(0, "rgba(5,12,25,0)");
      gradient.addColorStop(1, "rgba(5,12,25,0.92)");
      context.fillStyle = gradient;
      context.fillRect(0, 260, width, 415);

      context.direction = "rtl";
      context.textAlign = "right";
      context.textBaseline = "middle";

      // الهوية الثابتة للمنصة
      context.font = "bold 30px Tahoma, Arial";
      context.fillStyle = "#ffffff";
      context.fillText("نافذة العالم", 1115, 65);

      context.fillStyle = accent;
      context.fillRect(1010, 91, 105, 5);

      if (posterTemplate === "breaking") {
        context.fillStyle = "#e11d48";
        context.fillRect(0, 0, width, 13);
        context.fillRect(1080, 0, 120, height);

        context.fillStyle = "#e11d48";
        context.beginPath();
        context.roundRect(850, 125, 265, 58, 12);
        context.fill();

        context.fillStyle = "#ffffff";
        context.font = "bold 27px Tahoma, Arial";
        context.fillText("آخر الأخبار | عاجل", 1085, 154);

        context.fillStyle = "#e11d48";
        context.fillRect(1080, 365, 9, 205);
      } else if (posterTemplate === "report") {
        context.strokeStyle = "#d6ad60";
        context.lineWidth = 4;
        context.strokeRect(24, 24, 1152, 627);

        context.fillStyle = "rgba(10,20,35,0.88)";
        context.fillRect(0, 470, width, 205);

        context.fillStyle = "#d6ad60";
        context.fillRect(75, 455, 1050, 3);

        context.font = "bold 24px Tahoma, Arial";
        context.fillStyle = "#d6ad60";
        context.fillText("تقارير وتحليلات", 1115, 125);
      } else if (posterTemplate === "digital") {
        context.fillStyle = "rgba(8,18,38,0.90)";
        context.beginPath();
        context.roundRect(55, 365, 1090, 245, 28);
        context.fill();

        context.strokeStyle = "#38bdf8";
        context.lineWidth = 3;
        context.stroke();

        context.fillStyle = "#38bdf8";
        context.fillRect(1080, 395, 7, 180);

        context.font = "bold 23px Tahoma, Arial";
        context.fillStyle = "#7dd3fc";
        context.fillText("نافذة العالم | تغطية مستمرة", 1100, 425);
      } else {
        context.fillStyle = "rgba(8,18,38,0.22)";
        context.fillRect(0, 0, width, height);

        context.font = "bold 23px Tahoma, Arial";
        context.fillStyle = "#e2e8f0";
        context.fillText("تغطية إخبارية", 1115, 135);

        context.fillStyle = "#ffffff";
        context.fillRect(1080, 390, 5, 150);
      }

      // تقسيم العنوان إلى أسطر عربية مناسبة
      const words = posterTitle.trim().split(/\s+/).filter(Boolean);
      const lines = [];
      let line = "";

      context.font = `bold ${posterHeadlineSize}px Tahoma, Arial`;

      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (context.measureText(candidate).width > 1000 && line) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      }

      if (line) lines.push(line);

      const visibleLines = lines.slice(0, 3);
      const lineHeight = posterHeadlineSize + 12;
      let textY = posterHeadlinePosition -
        (visibleLines.length - 1) * lineHeight / 2;

      context.font = `bold ${posterHeadlineSize}px Tahoma, Arial`;
      context.fillStyle = posterHeadlineColor;

      for (const textLine of visibleLines) {
        context.fillText(textLine, 1110, textY, 1010);
        textY += lineHeight;
      }

      context.font = "bold 21px Tahoma, Arial";
      context.fillStyle =
        posterTemplate === "report" ? "#d6ad60" : "#e2e8f0";
      context.fillText("نافذة العالم | الخبر كما حدث", 1110, 635);
    };

    img.onerror = () => {
      setPosterError("تعذر تحميل الصورة للمعاينة. جرّب صورة أخرى.");
    };

    img.src = posterImage.imageUrl;
  }, [posterImage, posterTitle, posterTemplate, posterBlur, posterHeadlineColor, posterHeadlineSize, posterHeadlinePosition, posterOverlayOpacity]);

  function openPosterDesigner(image: MediaImage) {
    setPosterImage(image);
    setPosterTitle("");
    setPosterTemplate("editorial");
    setPosterHeadlineColor("#ffffff");
    setPosterHeadlineSize(48);
    setPosterHeadlinePosition(500);
    setPosterOverlayOpacity(0.30);
    setPosterError("");
    setPosterSavedUrl("");
  }

  function closePosterDesigner() {
    if (posterSaving) return;
    setPosterImage(null);
    setPosterError("");
    setPosterSavedUrl("");
  }

  async function savePoster() {
    if (!posterImage || !posterTitle.trim()) {
      setPosterError("اكتب عنوان الخبر أولاً.");
      return;
    }

    const canvas = posterCanvasRef.current;
    if (!canvas) {
      setPosterError("تعذرت قراءة معاينة البوستر.");
      return;
    }

    setPosterSaving(true);
    setPosterError("");

    try {
      const imageDataUrl = canvas.toDataURL("image/webp", 0.9);

      const response = await fetch("/api/admin/media/poster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaAssetId: posterImage.id,
          imageDataUrl,
          title: posterTitle.trim(),
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "تعذر حفظ البوستر.");
      }

      setPosterSavedUrl(result.imageUrl);
      await loadImages();
    } catch (err) {
      setPosterError(
        err instanceof Error ? err.message : "حدث خطأ أثناء حفظ البوستر.",
      );
    } finally {
      setPosterSaving(false);
    }
  }
  return (
    <section dir="rtl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <p className="text-sm text-slate-500">
            الصور المتاحة
          </p>

          <p className="mt-1 text-3xl font-black text-[#101C30]">
            {images.length}
          </p>

          <p className="mt-1 text-xs text-slate-400">
            صور معالجة وجاهزة للاستخدام في الأخبار
          </p>
        </div>

        <button
          type="button"
          onClick={loadImages}
          disabled={loading}
          className="rounded-xl bg-[#101C30] px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "جارٍ التحديث..." : "تحديث المكتبة"}
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          جارٍ تحميل الصور...
        </div>
      ) : images.length === 0 && !error ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-lg font-bold text-[#101C30]">
            مكتبة الوسائط فارغة
          </p>

          <p className="mt-2 text-sm text-slate-500">
            ستظهر هنا الصور بعد رفعها من محرر الأخبار.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {images.map((image) => (
            <article
              key={image.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
            >
              <div className="flex aspect-video items-center justify-center overflow-hidden bg-slate-100">
                <img
                  src={image.imageUrl}
                  alt="صورة من مكتبة نافذة العالم"
                  loading="lazy"
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="space-y-3 p-4">
                <p
                  dir="ltr"
                  className="truncate text-xs font-semibold text-slate-500"
                  title={image.name}
                >
                  {image.name}
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2">
                    <p className="text-slate-400">الأبعاد</p>
                    <p
                      className="mt-1 font-bold text-slate-700"
                      dir="ltr"
                    >
                      {image.width} × {image.height}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-2">
                    <p className="text-slate-400">حجم الملف</p>
                    <p
                      className="mt-1 font-bold text-slate-700"
                      dir="ltr"
                    >
                      {formatFileSize(image.size)}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-400">
                  تاريخ الإضافة:{" "}
                  {new Date(image.createdAt).toLocaleDateString("ar-IQ")}
                </p>

                <button
                  type="button"
                  onClick={() => openPosterDesigner(image)}
                  className="mb-3 w-full rounded-xl bg-sky-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-sky-800"
                >
                  تصميم بوستر صحفي
                </button>

                <button
                  type="button"
                  onClick={() => openEditor(image)}
                  className="w-full rounded-xl bg-[#101C30] px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-700"
                >
                  ✨ تعديل بالذكاء الاصطناعي
                </button>

                <button
                  type="button"
                  onClick={() => copyImageUrl(image.imageUrl)}
                  className="w-full rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-700"
                >
                  {copiedImage === image.imageUrl
                    ? "تم نسخ الرابط"
                    : "نسخ رابط الصورة"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {posterImage && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/80 p-4" role="dialog" aria-modal="true" aria-labelledby="poster-title">
          <div className="my-auto w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <div>
                <h2 id="poster-title" className="text-xl font-black text-[#101C30]">استوديو تصميم البوستر الصحفي</h2>
                <p className="mt-1 text-sm text-slate-500">الصورة محفوظة كما هي، والتصميم يضيف العنوان والهوية فقط.</p>
              </div>
              <button type="button" onClick={closePosterDesigner} disabled={posterSaving} className="rounded-xl bg-slate-100 px-4 py-2 font-bold text-slate-700">إغلاق</button>
            </div>

            <div className="space-y-5 p-5">
              <div>
                <label htmlFor="poster-headline" className="mb-2 block font-bold text-[#101C30]">عنوان الخبر على البوستر</label>
                <textarea
                  id="poster-headline"
                  value={posterTitle}
                  onChange={(event) => setPosterTitle(event.target.value.slice(0, 180))}
                  maxLength={180}
                  rows={2}
                  placeholder="اكتب عنوان الخبر هنا..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-7 text-slate-800 outline-none focus:border-sky-600"
                />
                <p className="mt-1 text-xs text-slate-400">{posterTitle.length} / 180 حرف</p>
              </div>

              <div>
                <label htmlFor="poster-template" className="mb-2 block font-bold text-[#101C30]">قالب التصميم</label>
                <select
                  id="poster-template"
                  value={posterTemplate}
                  onChange={(event) => setPosterTemplate(event.target.value as "editorial" | "breaking" | "report" | "digital")}
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-800"
                >
                  <option value="editorial">تحريري — أزرق</option>
                  <option value="breaking">عاجل — أحمر</option>
                  <option value="report">تقارير — ذهبي</option>
                  <option value="digital">رقمي — عصري</option>
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <label htmlFor="poster-blur" className="font-bold text-[#101C30]">قوة الضبابية خلف العنوان</label>
                  <span className="rounded-lg bg-slate-200 px-3 py-1 text-sm font-bold text-slate-700">{posterBlur}</span>
                </div>
                <input
                  id="poster-blur"
                  type="range"
                  min="0"
                  max="20"
                  step="1"
                  value={posterBlur}
                  onChange={(event) => setPosterBlur(Number(event.target.value))}
                  className="w-full cursor-pointer accent-sky-700"
                />
                <div className="mt-1 flex justify-between text-xs text-slate-500">
                  <span>بدون ضبابية</span>
                  <span>ضبابية قوية</span>
                </div>
              </div>
              <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="headline-color" className="mb-2 block font-bold text-[#101C30]">لون العنوان</label>
                  <input id="headline-color" type="color" value={posterHeadlineColor} onChange={(event) => setPosterHeadlineColor(event.target.value)} className="h-11 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-1" />
                </div>
                <div>
                  <div className="mb-2 flex justify-between">
                    <label htmlFor="headline-size" className="font-bold text-[#101C30]">حجم الخط</label>
                    <span className="text-sm font-bold">{posterHeadlineSize}</span>
                  </div>
                  <input id="headline-size" type="range" min="28" max="68" value={posterHeadlineSize} onChange={(event) => setPosterHeadlineSize(Number(event.target.value))} className="w-full accent-sky-700" />
                </div>
                <div>
                  <div className="mb-2 flex justify-between">
                    <label htmlFor="headline-position" className="font-bold text-[#101C30]">موضع العنوان عمودياً</label>
                    <span className="text-sm font-bold">{posterHeadlinePosition}</span>
                  </div>
                  <input id="headline-position" type="range" min="400" max="550" value={posterHeadlinePosition} onChange={(event) => setPosterHeadlinePosition(Number(event.target.value))} className="w-full accent-sky-700" />
                </div>
                <div>
                  <div className="mb-2 flex justify-between">
                    <label htmlFor="overlay-opacity" className="font-bold text-[#101C30]">شفافية الخلفية</label>
                    <span className="text-sm font-bold">{Math.round(posterOverlayOpacity * 100)}%</span>
                  </div>
                  <input id="overlay-opacity" type="range" min="0" max="0.9" step="0.05" value={posterOverlayOpacity} onChange={(event) => setPosterOverlayOpacity(Number(event.target.value))} className="w-full accent-sky-700" />
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <canvas ref={posterCanvasRef} className="block h-auto w-full" />
              </div>

              {posterSavedUrl && (
                <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm font-bold text-green-800">
                  تم حفظ البوستر في مكتبة الوسائط بنجاح.
                </div>
              )}

              {posterError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
                  {posterError}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-3">
                <button type="button" onClick={closePosterDesigner} disabled={posterSaving} className="rounded-xl bg-slate-100 px-5 py-3 font-bold text-slate-700">إلغاء</button>
                <button type="button" onClick={savePoster} disabled={posterSaving || !posterTitle.trim()} className="rounded-xl bg-sky-700 px-7 py-3 font-bold text-white hover:bg-sky-800 disabled:opacity-50">
                  {posterSaving ? "جارٍ حفظ البوستر..." : "حفظ البوستر"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-editor-title"
        >
          <div className="my-auto w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 p-5">
              <div>
                <h2
                  id="media-editor-title"
                  className="text-xl font-black text-[#101C30]"
                >
                  استوديو تعديل الصور
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  اكتب التغيير الذي تريد تنفيذه على الصورة
                </p>
              </div>

              <button
                type="button"
                onClick={closeEditor}
                disabled={editing}
                className="rounded-xl bg-slate-100 px-4 py-2 font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
              >
                إغلاق
              </button>
            </div>

            <div className="grid gap-6 p-5 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="font-bold text-[#101C30]">
                  الصورة الأصلية
                </h3>

                <div className="flex aspect-video items-center justify-center overflow-hidden rounded-2xl bg-slate-100">
                  <img
                    src={selectedImage.imageUrl}
                    alt="الصورة الأصلية قبل التعديل"
                    className="h-full w-full object-contain"
                  />
                </div>

                <p className="text-xs text-slate-500">
                  ستبقى هذه الصورة محفوظة دون تغيير.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="font-bold text-[#101C30]">
                  نتيجة التعديل
                </h3>

                <div className="flex aspect-video items-center justify-center overflow-hidden rounded-2xl border border-dashed border-slate-300 bg-slate-50">
                  {editResult ? (
                    <img
                      src={editResult.imageUrl}
                      alt="الصورة بعد التعديل"
                      className="h-full w-full object-contain"
                    />
                  ) : editing ? (
                    <div className="p-6 text-center">
                      <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-[#101C30]" />
                      <p className="font-bold text-[#101C30]">
                        جارٍ تنفيذ التعديل...
                      </p>
                      <p className="mt-2 text-xs text-slate-500">
                        قد تستغرق العملية بعض الوقت.
                      </p>
                    </div>
                  ) : (
                    <p className="p-6 text-center text-sm text-slate-400">
                      ستظهر الصورة المعدّلة هنا بعد اكتمال العملية.
                    </p>
                  )}
                </div>

                {editResult && (
                  <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-800">
                    تم حفظ النسخة الجديدة في مكتبة الوسائط.
                  </div>
                )}
              </div>

              <div className="space-y-3 lg:col-span-2">
                <label
                  htmlFor="image-edit-prompt"
                  className="block font-bold text-[#101C30]"
                >
                  تعليمات التعديل
                </label>

                <textarea
                  id="image-edit-prompt"
                  value={editPrompt}
                  onChange={(event) =>
                    setEditPrompt(event.target.value)
                  }
                  disabled={editing}
                  maxLength={2000}
                  rows={4}
                  placeholder="مثال: حوّل السماء إلى غروب ذهبي، مع الحفاظ على المباني والتفاصيل الأصلية دون تغيير..."
                  className="w-full resize-y rounded-2xl border border-slate-300 p-4 text-sm leading-7 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#101C30] focus:ring-2 focus:ring-slate-200 disabled:bg-slate-100"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-400">
                    {editPrompt.length} / 2000 حرف
                  </p>

                  <button
                    type="button"
                    onClick={editImage}
                    disabled={editing || !editPrompt.trim()}
                    className="rounded-xl bg-red-600 px-7 py-3 font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {editing
                      ? "جارٍ تعديل الصورة..."
                      : "✨ تنفيذ التعديل"}
                  </button>
                </div>

                {editError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
                    {editError}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
