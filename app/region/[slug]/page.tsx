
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

export default async function RegionPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const [{ slug }, { category: categorySlug }] = await Promise.all([
    params,
    searchParams,
  ]);

  const region = await prisma.region.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      description: true,
      isActive: true,
    },
  });

  if (!region || !region.isActive) notFound();

  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: {
      name: true,
      slug: true,
    },
  });

  const selectedCategory = categorySlug
    ? categories.find((item) => item.slug === categorySlug)
    : null;

  if (categorySlug && !selectedCategory) notFound();

  const articles = await prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      regionId: region.id,
      ...(selectedCategory
        ? { category: { slug: selectedCategory.slug } }
        : {}),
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
      category: {
        select: {
          name: true,
          slug: true,
        },
      },
    },
  });

  return (
    <main dir="rtl" className="min-h-screen bg-[#f5f7fa] text-[#172338]">
      <header className="bg-[#101c30] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <Link href="/" className="text-xl font-black">
            نافذة العالم
          </Link>

          <Link href="/" className="text-sm hover:text-[#ff6871]">
            الرئيسية
          </Link>
        </div>
      </header>

      <section className="bg-[#d83c46] text-white">
        <div className="mx-auto max-w-7xl px-5 py-8">
          <p className="mb-2 text-sm font-bold text-white/80">
            نافذة العالم | التغطية الجغرافية
          </p>

          <h1 className="text-3xl font-black md:text-4xl">
            أخبار {region.name}
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-8 text-white/90">
            {region.description ||
              `تابع أحدث الأخبار والتقارير من ${region.name} عبر نافذة العالم.`}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-8 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-black text-[#101c30]">
              تصفح الأخبار حسب القسم
            </h2>

            <Link
              href={`/region/${slug}`}
              className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
                !selectedCategory
                  ? "bg-[#101c30] text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              جميع الأقسام
            </Link>
          </div>

          <div className="flex flex-wrap gap-3">
            {categories.map((item) => (
              <Link
                key={item.slug}
                href={`/region/${slug}?category=${encodeURIComponent(item.slug)}`}
                className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
                  selectedCategory?.slug === item.slug
                    ? "bg-[#d83c46] text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {item.name}
              </Link>
            ))}
          </div>
        </div>

        <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-black text-[#101c30]">
            {selectedCategory
              ? `أخبار ${selectedCategory.name}`
              : `أحدث أخبار ${region.name}`}
          </h2>

          <span className="text-sm text-gray-500">
            {articles.length} خبر منشور
          </span>
        </div>

        {articles.length === 0 ? (
          <div className="rounded-2xl bg-white px-6 py-20 text-center shadow-sm">
            <h3 className="text-xl font-black text-[#101c30]">
              لا توجد أخبار منشورة في هذا التصنيف حالياً
            </h3>

            <p className="mt-3 text-sm leading-7 text-gray-500">
              ستظهر الأخبار هنا عند نشرها وربطها بهذه المنطقة.
            </p>

            {selectedCategory && (
              <Link
                href={`/region/${slug}`}
                className="mt-6 inline-block font-bold text-[#d83c46]"
              >
                عرض جميع أخبار المنطقة
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => {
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
                        className="h-52 w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-52 items-center justify-center bg-[#101c30] text-3xl font-black text-white">
                        نافذة العالم
                      </div>
                    )}

                    <div className="p-5">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#101c30] px-3 py-1 text-xs font-bold text-white">
                          {article.category.name}
                        </span>

                        <span className="text-xs text-gray-400">
                          {formatDate(article.publishedAt)}
                        </span>
                      </div>

                      <h3 className="text-lg font-black leading-relaxed text-[#101c30] transition group-hover:text-[#d83c46]">
                        {article.title}
                      </h3>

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
