
import Link from "next/link";
import { notFound } from "next/navigation";
import { isIP } from "node:net";
import { prisma } from "../../../lib/prisma";

export const instant = false;

function safeUrl(value: string | null) {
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
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function NewsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const article = await prisma.article.findFirst({
    where: {
      slug,
      status: "PUBLISHED",
    },
    select: {
      title: true,
      summary: true,
      content: true,
      imageUrl: true,
      originalUrl: true,
      publishedAt: true,
      category: {
        select: {
          name: true,
          slug: true,
        },
      },
      author: {
        select: {
          name: true,
        },
      },
      source: {
        select: {
          name: true,
        },
      },
      tags: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!article) notFound();

  const imageUrl = safeUrl(article.imageUrl);
  const originalUrl = safeUrl(article.originalUrl);

  return (
    <main dir="rtl" className="min-h-screen bg-[#f5f7fa] text-[#172338]">
      <header className="bg-[#101c30] text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-5">
          <Link href="/" className="text-xl font-black">
            نافذة العالم
          </Link>

          <Link
            href={`/category/${article.category.slug}`}
            className="text-sm font-semibold transition hover:text-[#ff6871]"
          >
            {article.category.name}
          </Link>
        </div>
      </header>

      <article className="mx-auto max-w-4xl px-5 py-10">
        <nav className="mb-6 text-sm text-gray-500">
          <Link href="/" className="hover:text-[#d83c46]">
            الرئيسية
          </Link>
          {" / "}
          <Link
            href={`/category/${article.category.slug}`}
            className="hover:text-[#d83c46]"
          >
            {article.category.name}
          </Link>
        </nav>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-9">
          <span className="inline-block rounded-md bg-[#d83c46] px-3 py-2 text-xs font-bold text-white">
            {article.category.name}
          </span>

          <h1 className="mt-5 text-2xl font-black leading-relaxed text-[#101c30] md:text-4xl">
            {article.title}
          </h1>

          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-500">
            <span>بقلم: {article.author.name}</span>
            <span>{formatDate(article.publishedAt)}</span>
            {article.source && (
              <span>المصدر: {article.source.name}</span>
            )}
          </div>

          {imageUrl && (
            <img
              src={imageUrl}
              alt={article.title}
              className="mt-8 max-h-[520px] w-full rounded-xl object-cover"
            />
          )}

          {article.summary && (
            <p className="mt-8 rounded-xl bg-[#f5f7fa] p-5 text-base font-semibold leading-9 text-gray-700">
              {article.summary}
            </p>
          )}

          <div className="mt-8 whitespace-pre-wrap break-words text-base leading-10 text-gray-700">
            {article.content}
          </div>

          {article.tags.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-2 border-t border-gray-100 pt-6">
              {article.tags.map((tag) => (
                <span
                  key={tag.name}
                  className="rounded-full bg-gray-100 px-4 py-2 text-xs text-gray-600"
                >
                  #{tag.name}
                </span>
              ))}
            </div>
          )}

          {originalUrl && (
            <div className="mt-8 border-t border-gray-100 pt-6">
              <a
                href={originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-bold text-[#d83c46] hover:underline"
              >
                رابط المصدر الأصلي
              </a>
            </div>
          )}
        </div>

        <div className="mt-8 text-center">
          <Link
            href="/"
            className="inline-block rounded-lg bg-[#101c30] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#243956]"
          >
            العودة إلى الصفحة الرئيسية
          </Link>
        </div>
      </article>

      <footer className="bg-[#0b1423] px-5 py-7 text-center text-xs text-gray-400">
        © 2026 نافذة العالم. جميع الحقوق محفوظة.
      </footer>
    </main>
  );
}
