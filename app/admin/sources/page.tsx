
import { prisma } from "../../../lib/prisma";
import { requireAdmin } from "../../../lib/auth/session";
import AddSourceForm from "./AddSourceForm";
import ImportRssForm from "./ImportRssForm";
import NewsRadar from "./NewsRadar";

export const instant = false;

export default async function SourcesPage() {
  await requireAdmin();

  const [sources, categories] = await Promise.all([
    prisma.source.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { articles: true },
        },
      },
    }),

    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
      },
    }),
  ]);

  const activeCount = sources.filter(
    (source) => source.isActive
  ).length;

  const importSources = sources.map((source) => ({
    id: source.id,
    name: source.name,
    type: source.type,
    isActive: source.isActive,
  }));

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 text-slate-800">
      <div className="mx-auto max-w-6xl p-5 md:p-8">

        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">
              نافذة العالم / الإدارة
            </p>

            <h1 className="mt-2 text-3xl font-black text-[#101C30]">
              إدارة مصادر الأخبار
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              إدارة المصادر التي تستخدمها المنصة لاستيراد الأخبار.
            </p>
          </div>

          <a
            href="/admin"
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold hover:bg-slate-50"
          >
            العودة إلى لوحة التحكم
          </a>
        </header>

        <section className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">
              إجمالي المصادر
            </p>

            <p className="mt-2 text-3xl font-black text-[#101C30]">
              {sources.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">
              المصادر المفعلة
            </p>

            <p className="mt-2 text-3xl font-black text-emerald-600">
              {activeCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">
              المصادر المعطلة
            </p>

            <p className="mt-2 text-3xl font-black text-amber-600">
              {sources.length - activeCount}
            </p>
          </div>
        </section>

        <AddSourceForm />

        <ImportRssForm
          sources={importSources}
          categories={categories}
        />

        {categories.length === 0 && (
          <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            لا توجد تصنيفات حتى الآن. أضف تصنيفاً قبل استيراد الأخبار.
          </p>
        )}

        <NewsRadar categories={categories} />

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-5">
            <h2 className="text-lg font-black text-[#101C30]">
              قائمة المصادر
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              المصادر المسجلة في قاعدة بيانات المنصة.
            </p>
          </div>

          {sources.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-lg font-bold text-slate-700">
                لا توجد مصادر مسجلة حتى الآن.
              </p>

              <p className="mt-2 text-sm text-slate-500">
                أضف أول مصدر RSS من النموذج أعلاه.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sources.map((source) => (
                <article
                  key={source.id}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-[#101C30]">
                        {source.name}
                      </h3>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          source.isActive
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {source.isActive ? "مفعل" : "معطل"}
                      </span>
                    </div>

                    <p
                      dir="ltr"
                      className="mt-2 break-all text-left text-sm text-blue-700"
                    >
                      {source.url}
                    </p>

                    <p className="mt-2 text-xs text-slate-500">
                      نوع المصدر: {source.type} · عدد الأخبار المرتبطة:{" "}
                      {source._count.articles}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      آخر جلب:{" "}
                      {source.lastFetched
                        ? source.lastFetched.toLocaleString("ar-IQ")
                        : "لم يتم الجلب بعد"}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
