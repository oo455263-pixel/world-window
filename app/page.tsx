
import Link from "next/link";
import { prisma } from "../lib/prisma";
import { isIP } from "node:net";

export const instant = false;

const categories = [
  { name: "الرئيسية", slug: "" },
  { name: "العراق", slug: "iraq" },
  { name: "العالم", slug: "world" },
  { name: "السياسة", slug: "politics" },
  { name: "الاقتصاد", slug: "economy" },
  { name: "التكنولوجيا", slug: "technology" },
  { name: "الرياضة", slug: "sports" },
  { name: "الصحة", slug: "health" },
  { name: "الثقافة", slug: "culture" },
];

function formatDate(date: Date | null) {
  if (!date) return "أخبار نافذة العالم";

  return new Intl.DateTimeFormat("ar-IQ", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function getSafeImageUrl(url: string | null) {
  if (!url) return null;

  try {
    const parsed = new URL(url.trim());

    const hostname = parsed.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");

    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== "443") return null;

    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      isIP(hostname) !== 0
    ) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export default async function Home() {
  const articles = await prisma.article.findMany({
    where: {
      status: "PUBLISHED",
    },
    orderBy: [
      { publishedAt: "desc" },
      { createdAt: "desc" },
    ],
    take: 12,
    include: {
      category: true,
    },
  });

  const featuredArticle =
    articles.find((article) => article.isFeatured) ?? articles[0];

  const otherArticles = featuredArticle
    ? articles.filter((article) => article.id !== featuredArticle.id)
    : [];

  return (
    <main dir="rtl" className="min-h-screen bg-[#f5f7fa] text-[#172338]">
      {/* الشريط العلوي */}
      <div className="bg-[#101c30] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
          <span>نافذة العالم | العالم بين يديك</span>
          <span>أخبار موثوقة.. رؤية أوسع.. معرفة بلا حدود</span>
        </div>
      </div>

      {/* رأس الموقع */}
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#101c30] text-3xl font-black text-white">
              ن
            </div>

            <div>
              <h1 className="text-3xl font-black tracking-tight text-[#101c30]">
                نافذة <span className="text-[#d83c46]">العالم</span>
              </h1>
              <p className="mt-1 text-xs text-gray-500">
                العالم بين يديك
              </p>
            </div>
          </Link>

          <a
            href="#latest"
            className="rounded-lg bg-[#d83c46] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#bd303a]"
          >
            أحدث الأخبار
          </a>
        </div>

        {/* قائمة الأقسام */}
        <nav className="bg-[#101c30] text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap gap-x-7 gap-y-3 px-5 py-4 text-sm font-semibold">
            {categories.map((category) => (
              <Link
                key={category.name}
                href={
                  category.slug
                    ? `/category/${category.slug}`
                    : "/"
                }
                className="transition hover:text-[#ff6871]"
              >
                {category.name}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      {/* شريط تعريفي */}
      <section className="bg-[#d83c46] text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-5 py-3">
          <span className="shrink-0 rounded bg-white px-3 py-1 text-xs font-black text-[#d83c46]">
            نافذة العالم
          </span>
          <p className="text-sm font-semibold">
            تابع آخر المستجدات والأخبار من العراق والعالم
          </p>
        </div>
      </section>

      {/* المحتوى الرئيسي */}
      <section
        id="latest"
        className="mx-auto max-w-7xl px-5 py-10"
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-bold text-[#d83c46]">
              نافذتك إلى العالم
            </p>
            <h2 className="text-2xl font-black md:text-3xl">
              أحدث الأخبار والتقارير
            </h2>
          </div>

          <span className="text-sm text-gray-500">
            {articles.length > 0
              ? `${articles.length} أخبار منشورة`
              : "تغطية شاملة"}
          </span>
        </div>

        {articles.length === 0 ? (
          /* حالة عدم وجود أخبار منشورة */
          <div className="rounded-2xl border border-gray-200 bg-white px-6 py-20 text-center shadow-sm">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-[#101c30] text-4xl font-black text-white">
              ن
            </div>

            <h3 className="mb-4 text-2xl font-black text-[#101c30]">
              نافذة العالم تستعد للانطلاق
            </h3>

            <p className="mx-auto max-w-lg text-sm leading-8 text-gray-500">
              نعمل على تجهيز أحدث الأخبار والتقارير من مصادر متنوعة.
              ترقبوا قريباً انطلاق تغطيتنا الإخبارية.
            </p>

            <div className="mx-auto mt-8 h-1 w-20 rounded-full bg-[#d83c46]" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* الخبر الرئيسي */}
            {featuredArticle && (
              <article className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:shadow-lg lg:row-span-2">
                <Link href={`/news/${featuredArticle.slug}`}>
                  <div className="relative overflow-hidden">
                    {getSafeImageUrl(featuredArticle.imageUrl) ? (
                      <img
                        src={getSafeImageUrl(featuredArticle.imageUrl)!}
                        alt={featuredArticle.title}
                        loading="eager"
                        className="h-72 w-full object-cover transition duration-500 group-hover:scale-105 md:h-96"
                      />
                    ) : (
                      <div className="flex h-72 items-center justify-center bg-[#101c30] text-5xl font-black text-white md:h-96">
                        نافذة العالم
                      </div>
                    )}

                    <span className="absolute right-4 top-4 rounded-md bg-[#d83c46] px-3 py-2 text-xs font-bold text-white">
                      {featuredArticle.category.name}
                    </span>
                  </div>

                  <div className="p-6">
                    <p className="mb-3 text-xs text-gray-400">
                      {formatDate(featuredArticle.publishedAt)}
                    </p>

                    <h3 className="mb-4 text-xl font-black leading-relaxed text-[#101c30] transition group-hover:text-[#d83c46] md:text-2xl">
                      {featuredArticle.title}
                    </h3>

                    <p className="text-sm leading-8 text-gray-500">
                      {featuredArticle.summary?.trim() ||
                        "تابع تفاصيل هذا الخبر عبر نافذة العالم."}
                    </p>

                    <div className="mt-6 border-t border-gray-100 pt-4 text-sm font-bold text-[#d83c46]">
                      اقرأ المزيد ←
                    </div>
                  </div>
                </Link>
              </article>
            )}

            {/* بقية الأخبار */}
            {otherArticles.map((article) => (
              <article
                key={article.id}
                className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                <Link href={`/news/${article.slug}`}>
                  <div className="relative overflow-hidden">
                    {getSafeImageUrl(article.imageUrl) ? (
                      <img
                        src={getSafeImageUrl(article.imageUrl)!}
                        alt={article.title}
                        loading="lazy"
                        className="h-52 w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-52 items-center justify-center bg-[#101c30] text-3xl font-black text-white">
                        نافذة العالم
                      </div>
                    )}

                    <span className="absolute right-4 top-4 rounded-md bg-[#d83c46] px-3 py-2 text-xs font-bold text-white">
                      {article.category.name}
                    </span>
                  </div>

                  <div className="p-5">
                    <p className="mb-3 text-xs text-gray-400">
                      {formatDate(article.publishedAt)}
                    </p>

                    <h3 className="mb-3 text-lg font-black leading-relaxed text-[#101c30] transition group-hover:text-[#d83c46]">
                      {article.title}
                    </h3>

                    <p className="text-sm leading-7 text-gray-500">
                      {article.summary?.trim() ||
                        "تابع تفاصيل هذا الخبر عبر نافذة العالم."}
                    </p>

                    <div className="mt-5 border-t border-gray-100 pt-4 text-sm font-bold text-[#d83c46]">
                      اقرأ المزيد ←
                    </div>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* تعريف المنصة */}
      <section className="bg-[#101c30] px-5 py-14 text-center text-white">
        <h2 className="mb-4 text-2xl font-black">
          نافذة العالم.. العالم بين يديك
        </h2>

        <p className="mx-auto max-w-2xl text-sm leading-8 text-gray-300">
          منصة إخبارية تسعى إلى تقديم المعرفة والأخبار والتقارير
          من مصادر متنوعة، برؤية واضحة ومحتوى مسؤول.
        </p>
      </section>

      {/* التذييل */}
      <footer className="bg-[#0b1423] px-5 py-7 text-center text-xs text-gray-400">
        © 2026 نافذة العالم. جميع الحقوق محفوظة.
      </footer>
    </main>
  );
}
