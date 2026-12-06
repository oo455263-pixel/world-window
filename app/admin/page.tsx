
import { prisma } from "../../lib/prisma";
import { requireAdmin } from "../../lib/auth/session";
import { connection } from "next/server";
import { logoutAction } from "./actions";

export const instant = false;

const statusLabels: Record<string, string> = {
  DRAFT: "مسودة",
  PENDING: "قيد المراجعة",
  PUBLISHED: "منشور",
  SCHEDULED: "مجدول",
  REJECTED: "مرفوض",
};

export default async function AdminPage() {
  await connection();
  await requireAdmin();

  const articles = await prisma.article.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      category: true,
      source: true,
    },
    take: 50,
  });

  const drafts = articles.filter((a) => a.status === "DRAFT").length;
  const pending = articles.filter((a) => a.status === "PENDING").length;
  const published = articles.filter((a) => a.status === "PUBLISHED").length;

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 text-slate-800">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 flex-col bg-[#101C30] text-white md:flex">
          <div className="border-b border-white/10 px-6 py-7">
            <h1 className="text-2xl font-black">
              نافذة <span className="text-red-400">العالم</span>
            </h1>
            <p className="mt-2 text-xs text-slate-400">
              نظام الإدارة والتحرير
            </p>
          </div>

          <nav className="flex-1 space-y-2 p-4">
            <a href="/admin" className="flex items-center gap-3 rounded-xl bg-red-600 px-4 py-3 font-bold">
              <span>▦</span> الرئيسية
            </a>

            <a href="/admin#news" className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-300 hover:bg-white/10">
              <span>▤</span> إدارة الأخبار
            </a>

            <a href="/admin#categories" className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-300 hover:bg-white/10">
              <span>▣</span> التصنيفات
            </a>

            <a href="/admin/sources" className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-300 hover:bg-white/10">
              <span>◉</span> مصادر الأخبار
            </a>

            <a href="/admin/media" className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-300 hover:bg-white/10">
              <span>▧</span> مكتبة الوسائط
            </a>

            <a href="/admin#team" className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-300 hover:bg-white/10">
              <span>♙</span> فريق التحرير
            </a>

            <a href="/admin#settings" className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-300 hover:bg-white/10">
              <span>⚙</span> الإعدادات
            </a>
          </nav>

          <div className="border-t border-white/10 p-5">
            <p className="text-xs text-slate-400">إصدار المنصة</p>
            <p className="mt-1 text-sm font-semibold">نافذة العالم 1.0</p>
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-5 md:px-8">
            <div>
              <p className="text-xs text-slate-400">نافذة العالم / الإدارة</p>
              <h2 className="mt-1 text-xl font-bold text-[#101C30]">
                لوحة التحكم
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-left">
                <p className="text-sm font-bold">فريق التحرير</p>
                <p className="text-xs text-slate-400">إدارة المنصة</p>
              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#101C30] font-bold text-white">
                ن
              </div>

              <form action={logoutAction}>
                <button
                  type="submit"
                  className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
                >
                  تسجيل الخروج
                </button>
              </form>
            </div>
          </header>

          <div className="p-5 md:p-8">
            <div className="mb-6">
              <a
                href="/admin/articles/new"
                className="inline-flex rounded-xl bg-red-600 px-6 py-3 font-bold text-white hover:bg-red-700"
              >
                + إضافة خبر جديد
              </a>
            </div>

            <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-2xl font-black text-[#101C30]">
                  أهلاً بك في مركز الإدارة
                </h3>
                <p className="mt-2 text-sm text-slate-500">
                  تابع الأخبار والمصادر وحالة العمل التحريري.
                </p>
              </div>

              <a href="/" className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-bold hover:bg-slate-50">
                مشاهدة الموقع ↗
              </a>
            </div>

            <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">إجمالي الأخبار</p>
                <p className="mt-3 text-3xl font-black text-[#101C30]">{articles.length}</p>
                <p className="mt-2 text-xs text-slate-400">خبر محفوظ في قاعدة البيانات</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">المسودات</p>
                <p className="mt-3 text-3xl font-black text-amber-600">{drafts}</p>
                <p className="mt-2 text-xs text-slate-400">تحتاج إلى تحرير ومراجعة</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">قيد المراجعة</p>
                <p className="mt-3 text-3xl font-black text-blue-600">{pending}</p>
                <p className="mt-2 text-xs text-slate-400">بانتظار قرار المحرر</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">الأخبار المنشورة</p>
                <p className="mt-3 text-3xl font-black text-emerald-600">{published}</p>
                <p className="mt-2 text-xs text-slate-400">منشورة على الموقع</p>
              </div>
            </div>

            <div id="news" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
                <div>
                  <h3 className="text-lg font-black text-[#101C30]">آخر الأخبار المستوردة</h3>
                  <p className="mt-1 text-xs text-slate-400">الأخبار المحفوظة في قاعدة البيانات</p>
                </div>
                <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600">
                  {articles.length} خبر
                </span>
              </div>

              {articles.length === 0 ? (
                <p className="p-10 text-center text-slate-500">لا توجد أخبار حالياً.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {articles.map((article) => (
                    <article key={article.id} className="flex flex-col gap-4 p-5 transition hover:bg-slate-50 sm:flex-row sm:items-center">
                      {article.imageUrl ? (
                        <img
                          src={article.imageUrl}
                          alt=""
                          className="h-28 w-full rounded-xl object-cover sm:w-40"
                        />
                      ) : (
                        <div className="flex h-28 w-full items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-400 sm:w-40">
                          لا توجد صورة
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                            {statusLabels[article.status] ?? article.status}
                          </span>
                          <span className="text-xs text-slate-500">{article.category.name}</span>
                        </div>

                        <h4 className="font-bold leading-7 text-[#101C30]">
                          {article.title}
                        </h4>

                        <p className="mt-2 text-xs text-slate-500">
                          المصدر: {article.source?.name ?? "إدخال يدوي"}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          تاريخ الإضافة: {article.createdAt.toLocaleDateString("ar-IQ")}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2">
                        <a
                          href={`/admin/articles/${article.id}/edit`}
                          className="inline-block rounded-lg bg-[#101C30] px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
                        >
                          تحرير الخبر ✎
                        </a>

                        {article.originalUrl && (
                          <a
                            href={article.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
                          >
                            المصدر الأصلي ↗
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <footer className="py-8 text-center text-xs text-slate-400">
              نافذة العالم — العالم بين يديك
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}
