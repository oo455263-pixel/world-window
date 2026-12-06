
import { prisma } from "../../../../../lib/prisma";
import { notFound } from "next/navigation";
import { requireAdmin } from "../../../../../lib/auth/session";
import ArticleEditor from "./ArticleEditor";
import AiArticleAssistant from "./AiArticleAssistant";

export const instant = false;

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditArticlePage({ params }: PageProps) {
  await requireAdmin();

  const { id } = await params;

  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      source: true,
    },
  });

  if (!article) {
    notFound();
  }

  const [categories, regions] = await Promise.all([
    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        isActive: true,
      },
    }),

    prisma.region.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        isActive: true,
      },
    }),
  ]);

  const originalTitle = article.originalTitle || article.title;
  const originalContent = article.originalContent || article.content;

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-100 p-6 text-slate-900"
    >
      <div className="mx-auto max-w-5xl">
        <a
          href="/admin"
          className="mb-6 inline-block text-sm text-blue-700 hover:underline"
        >
          ← العودة إلى لوحة التحكم
        </a>

        <div className="mb-6 rounded-2xl bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold">تحرير الخبر</h1>
          <p className="mt-2 text-sm text-slate-500">
            عدّل بيانات الخبر ثم اضغط حفظ التعديلات.
          </p>
        </div>

        <AiArticleAssistant
          articleId={article.id}
          originalTitle={originalTitle}
          originalContent={originalContent}
        />

        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold">
            محرر الخبر
          </h2>

          <ArticleEditor
            article={{
              id: article.id,
              title: article.title,
              summary: article.summary ?? "",
              content: article.content,
              categoryId: article.categoryId,
              regionId: article.regionId,
              imageUrl: article.imageUrl ?? "",
              sourceName: article.source?.name ?? "إدخال يدوي",
              originalUrl: article.originalUrl,
              status: article.status,
              seoTitle: article.seoTitle ?? "",
              seoDescription: article.seoDescription ?? "",
              keywords: article.keywords ?? [],
            }}
            categories={categories}
            regions={regions}
          />
        </section>

        <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
          تنبيه: حفظ التعديلات لا يعني نشر الخبر. تبقى حالة الخبر كما هي،
          ويجب التأكد من صحة المعلومات وحقوق استخدام الصور قبل النشر.
        </p>
      </div>
    </main>
  );
}
