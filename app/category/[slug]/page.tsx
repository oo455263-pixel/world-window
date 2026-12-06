
import Link from "next/link";
import { notFound } from "next/navigation";
import { isIP } from "node:net";
import { prisma } from "../../../lib/prisma";

export const instant = false;

function safeImageUrl(value: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value.trim());
    const hostname = url.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443") ||
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      isIP(hostname) !== 0
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function formatDate(date: Date | null) {
  if (!date) return "تاريخ النشر غير محدد";

  return new Intl.DateTimeFormat("ar-IQ", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const category = await prisma.category.findUnique({
    where: { slug },
    select: {
      name: true,
      description: true,
      articles: {
        where: {
          status: "PUBLISHED",
        },
        orderBy: [
          { publishedAt: "desc" },
          { createdAt: "desc" },
        ],
        take: 30,
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          imageUrl: true,
          publishedAt: true,
        },
      },
    },
  });

  if (!category) notFound();

  return (
    <main dir="rtl" className="min-h-screen bg-[#f5f7fa] text-[#172338]">
      <header className="bg-[#101c30] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5">
          <Link href="/" className="text-xl font-black">
            نافذة العالم
          </Link>

          <Link href="/" className="text-sm hover:text-[#ff6871]">
            الرئيسية
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-8 rounded-2xl bg-white p-7 shadow-sm">
          <p className="mb-2 text-sm font-bold text-[#d83c46]">
            تصفح الأخبار حسب القسم
          </p>

          <h1 className="text-3xl font-black text-[#101c30]">
            {category.name}
          </h1>

          {category.description && (
            <p className="mt-3 leading-8 text-gray-500">
              {category.description}
            </p>
          )}

          <p className="mt-4 text-sm text-gray-500">
            عدد الأخبار المعروضة: {category.articles.length}
          </p>
        </div>

        {category.articles.length === 0 ? (
          <div className="rounded-2xl bg-white px-6 py-20 text-center shadow-sm">
            <h2 className="text-xl font-black text-[#101c30]">
              لا توجد أخبار منشورة في هذا القسم حالياً
            </h2>

            <Link
              href="/"
              className="mt-6 inline-block font-bold text-[#d83c46]"
            >
              العودة إلى الرئيسية
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {category.articles.map((article) => {
              const imageUrl = safeImageUrl(article.imageUrl);

              return (
                <article
                  key={article.id}
                  className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <Link href={`/news/${article.slug}`}>
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={article.title}
                        loading="lazy"
                        className="h-52 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-52 items-center justify-center bg-[#101c30] text-3xl font-black text-white">
                        نافذة العالم
                      </div>
                    )}

                    <div className="p-5">
                      <p className="mb-3 text-xs text-gray-400">
                        {formatDate(article.publishedAt)}
                      </p>

                      <h2 className="text-lg font-black leading-relaxed text-[#101c30] transition group-hover:text-[#d83c46]">
                        {article.title}
                      </h2>

                      {article.summary && (
                        <p className="mt-3 line-clamp-3 text-sm leading-7 text-gray-500">
                          {article.summary}
                        </p>
                      )}

                      <p className="mt-5 border-t border-gray-100 pt-4 text-sm font-bold text-[#d83c46]">
                        اقرأ الخبر ←
                      </p>
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="bg-[#0b1423] px-5 py-7 text-center text-xs text-gray-400">
        © 2026 نافذة العالم. جميع الحقوق محفوظة.
      </footer>
    </main>
  );
}
