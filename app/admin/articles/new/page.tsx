import { connection } from "next/server";
import Link from "next/link";
import { prisma } from "../../../../lib/prisma";
import { requireAdmin } from "../../../../lib/auth/session";
import NewArticleForm from "./NewArticleForm";

export const instant = false;

export default async function NewArticlePage() {
  await connection();
  await requireAdmin();

  const [categories, regions] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.region.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 px-4 py-8 text-slate-800">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#101C30]">
              إضافة خبر جديد
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              اكتب تفاصيل الخبر واحفظه للمراجعة قبل النشر.
            </p>
          </div>

          <Link
            href="/admin"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold"
          >
            العودة إلى لوحة الإدارة
          </Link>
        </div>

        {categories.length === 0 ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-6">
            <p className="font-bold text-amber-800">
              لا توجد أقسام نشطة في قاعدة البيانات حتى الآن.
            </p>
            <p className="mt-2 text-sm text-slate-600">
              يجب تفعيل قسم قبل إنشاء الخبر.
            </p>
          </div>
        ) : (
          <NewArticleForm
            categories={categories}
            regions={regions}
          />
        )}
      </div>
    </main>
  );
}
