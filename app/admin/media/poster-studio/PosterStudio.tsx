"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  title: string;
  imageUrl: string;
  mediaAssetId: string;
  onClose: () => void;
  onSaved?: (imageUrl: string) => void;
};

export default function PosterStudio({
  title,
  imageUrl,
  mediaAssetId,
  onClose,
  onSaved,
}: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const savingRef = useRef(false);
  const onSavedRef = useRef(onSaved);
  const mediaAssetIdRef = useRef(mediaAssetId);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  onSavedRef.current = onSaved;
  mediaAssetIdRef.current = mediaAssetId;

  function sendInitialData() {
    frameRef.current?.contentWindow?.postMessage(
      {
        type: "poster:init",
        title,
        imageUrl,
      },
      window.location.origin
    );
  }

  useEffect(() => {
    async function handleMessage(event: MessageEvent) {
      const frame = frameRef.current;

      if (
        event.origin !== window.location.origin ||
        event.source !== frame?.contentWindow
      ) {
        return;
      }

      const data = event.data;

      if (!data || data.type !== "poster:save") return;

      if (savingRef.current) return;

      if (
        typeof data.imageDataUrl !== "string" ||
        typeof data.title !== "string" ||
        !Number.isFinite(Number(data.width)) ||
        !Number.isFinite(Number(data.height))
      ) {
        return;
      }

      const currentMediaAssetId = mediaAssetIdRef.current;

      if (!currentMediaAssetId) {
        setError("الصورة الأصلية غير مرتبطة بمكتبة الوسائط.");
        return;
      }

      savingRef.current = true;
      setSaving(true);
      setError("");

      try {
        const response = await fetch("/api/admin/media/poster", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mediaAssetId: currentMediaAssetId,
            imageDataUrl: data.imageDataUrl,
            title: data.title,
            width: Number(data.width),
            height: Number(data.height),
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "تعذر حفظ البوستر.");
        }

        frameRef.current?.contentWindow?.postMessage(
          {
            type: "poster:saved",
            message: "تم حفظ البوستر في مكتبة الوسائط بنجاح.",
          },
          window.location.origin
        );

        if (typeof result.imageUrl === "string") {
          onSavedRef.current?.(result.imageUrl);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "حدث خطأ أثناء حفظ البوستر.";

        setError(message);

        frameRef.current?.contentWindow?.postMessage(
          {
            type: "poster:error",
            message,
          },
          window.location.origin
        );
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    }

    window.addEventListener("message", handleMessage);

    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-slate-950"
      dir="rtl"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 shadow-lg">
        <div>
          <h2 className="font-black text-slate-900">
            استوديو بوسترات الأخبار
          </h2>
          <p className="text-xs text-slate-500">
            التصميم الأصلي — الحفظ في مكتبة الوسائط
          </p>
        </div>

        <div className="flex items-center gap-3">
          {saving && (
            <span className="text-sm font-bold text-blue-700">
              جارٍ حفظ البوستر...
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 font-bold text-slate-800 hover:bg-slate-100"
          >
            إغلاق الاستوديو
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="shrink-0 bg-red-100 px-4 py-2 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <iframe
        ref={frameRef}
        src="/poster-studio.html"
        title="استوديو بوسترات الأخبار الأصلي"
        onLoad={sendInitialData}
        className="min-h-0 w-full flex-1 border-0 bg-white"
      />
    </div>
  );
}
