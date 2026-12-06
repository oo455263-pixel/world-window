import { requireAdmin } from "../../../lib/auth/session";
import MediaLibrary from "./MediaLibrary";

export const instant = false;

export default async function MediaPage() {
  await requireAdmin();

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 text-slate-800">
      <div className="mx-auto max-w-7xl p-5 md:p-8">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">
              نافذة العالم / الإدارة
            </p>

            <h1 className="mt-2 text-3xl font-black text-[#101C30]">
              مكتبة الوسائط
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              إدارة الصور المستخدمة في أخبار المنصة وإعادة استخدامها.
            </p>
          </div>

          <a
            href="/admin"
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold hover:bg-slate-50"
          >
            العودة إلى لوحة التحكم
          </a>
        </header>

        <MediaLibrary />
      </div>
    </main>
  );
}
