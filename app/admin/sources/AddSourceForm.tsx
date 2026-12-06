
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AddSourceForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/sources", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
          url: url.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "تعذرت إضافة المصدر."
        );
      }

      setName("");
      setUrl("");
      setMessage("تمت إضافة المصدر بنجاح.");

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "حدث خطأ غير متوقع."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-black text-[#101C30]">
        إضافة مصدر أخبار جديد
      </h2>

      <p className="mt-2 text-sm text-slate-500">
        أدخل اسم المصدر ورابط تغذية RSS الخاص به.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 grid gap-4">
        <div>
          <label
            htmlFor="source-name"
            className="mb-2 block text-sm font-bold text-slate-700"
          >
            اسم المصدر
          </label>

          <input
            id="source-name"
            type="text"
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="مثال: وكالة الأنباء"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label
            htmlFor="source-url"
            className="mb-2 block text-sm font-bold text-slate-700"
          >
            رابط RSS
          </label>

          <input
            id="source-url"
            type="url"
            required
            maxLength={2048}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/feed"
            dir="ltr"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-left outline-none focus:border-blue-500"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        {message && (
          <p className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-700">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "جارٍ إضافة المصدر..." : "إضافة المصدر"}
        </button>
      </form>
    </section>
  );
}
