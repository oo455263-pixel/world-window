
import Parser from "rss-parser";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { prisma } from "../lib/prisma";

const parser = new Parser({
  timeout: 15000,
  headers: {
    "User-Agent": "Nafedat-Alalam-NewsBot/1.0",
  },
});

const MAX_FEED_SIZE = 2 * 1024 * 1024;
const MAX_ARTICLES_PER_SOURCE = 20;

function cleanText(value: string | undefined | null): string {
  if (!value) return "";

  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function isAllowedFeedUrl(value: string): boolean {
  try {
    const url = new URL(value);

    if (!["http:", "https:"].includes(url.protocol)) return false;
    if (url.username || url.password) return false;

    const hostname = url.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "");

    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      isIP(hostname) !== 0
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function createSlug(url: string): string {
  const hash = createHash("sha256")
    .update(url)
    .digest("hex")
    .slice(0, 24);

  return `rss-${hash}`;
}

async function fetchFeed(url: string) {
  if (!isAllowedFeedUrl(url)) {
    throw new Error("عنوان مصدر RSS غير مسموح به.");
  }

  const response = await fetch(url, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      "User-Agent": "Nafedat-Alalam-NewsBot/1.0",
      Accept: "application/rss+xml, application/xml, text/xml, */*",
    },
  });

  if (!response.ok) {
    throw new Error(`فشل جلب المصدر: HTTP ${response.status}`);
  }

  const xml = await response.text();

  if (Buffer.byteLength(xml, "utf8") > MAX_FEED_SIZE) {
    throw new Error("حجم ملف RSS أكبر من الحد المسموح.");
  }

  return parser.parseString(xml);
}

async function main() {
  console.log("\n================================");
  console.log("بدء استيراد أخبار نافذة العالم");
  console.log("================================\n");

  const admin = await prisma.user.findFirst({
    where: { role: "ADMIN" },
    select: { id: true, name: true },
  });

  if (!admin) {
    throw new Error("لم يتم العثور على مستخدم ADMIN في قاعدة البيانات.");
  }

  const category = await prisma.category.findFirst({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });

  if (!category) {
    throw new Error("لا يوجد قسم نشط لاستقبال الأخبار.");
  }

  const sources = await prisma.source.findMany({
    where: {
      isActive: true,
      type: "RSS",
    },
    orderBy: { createdAt: "asc" },
  });

  if (sources.length === 0) {
    console.log("لا توجد مصادر RSS نشطة حاليًا.");
    console.log("أضف مصدر RSS من قاعدة البيانات أو لوحة الإدارة أولًا.");
    return;
  }

  console.log(`المحرر المسؤول: ${admin.name}`);
  console.log(`القسم الافتراضي: ${category.name}`);
  console.log(`عدد المصادر النشطة: ${sources.length}\n`);

  let imported = 0;
  let duplicates = 0;
  let skipped = 0;
  let errors = 0;

  for (const source of sources) {
    console.log(`\nجاري فحص المصدر: ${source.name}`);

    try {
      const feed = await fetchFeed(source.url);
      const items = feed.items.slice(0, MAX_ARTICLES_PER_SOURCE);

      console.log(`عدد العناصر المستلمة: ${items.length}`);

      for (const item of items) {
        const title = cleanText(item.title);
        const articleUrl = item.link?.trim();

        if (!title || !articleUrl) {
          skipped++;
          continue;
        }

        let parsedArticleUrl: URL;

        try {
          parsedArticleUrl = new URL(articleUrl);
        } catch {
          skipped++;
          continue;
        }

        if (
          !["http:", "https:"].includes(parsedArticleUrl.protocol)
        ) {
          skipped++;
          continue;
        }

        const normalizedUrl = parsedArticleUrl.toString();

        const existing = await prisma.article.findUnique({
          where: { originalUrl: normalizedUrl },
          select: { id: true },
        });

        if (existing) {
          duplicates++;
          continue;
        }

        const content =
          cleanText(item.contentSnippet) ||
          cleanText(item.content) ||
          cleanText(item.summary) ||
          title;

        const summary = content.slice(0, 500);

        const imageUrl =
          item.enclosure?.url &&
          /^https:\/\//i.test(item.enclosure.url)
            ? item.enclosure.url
            : null;

        const publishedDate = item.isoDate
          ? new Date(item.isoDate)
          : item.pubDate
            ? new Date(item.pubDate)
            : null;

        const publishedAt =
          publishedDate && !Number.isNaN(publishedDate.getTime())
            ? publishedDate
            : null;

        await prisma.article.create({
          data: {
            title: title.slice(0, 250),
            slug: createSlug(normalizedUrl),
            summary,
            content: content.slice(0, 30000),
            imageUrl,
            status: "DRAFT",
            originalUrl: normalizedUrl,
            authorId: admin.id,
            categoryId: category.id,
            sourceId: source.id,
            publishedAt,
          },
        });

        imported++;
        console.log(`+ تم استيراد: ${title}`);
      }

      await prisma.source.update({
        where: { id: source.id },
        data: { lastFetched: new Date() },
      });

      console.log(`اكتمل المصدر: ${source.name}`);
    } catch (error) {
      errors++;

      const message =
        error instanceof Error ? error.message : String(error);

      console.error(`خطأ في المصدر ${source.name}: ${message}`);
    }
  }

  console.log("\n================================");
  console.log("انتهى استيراد الأخبار");
  console.log("================================");
  console.log(`الأخبار المستوردة: ${imported}`);
  console.log(`الأخبار المكررة: ${duplicates}`);
  console.log(`العناصر المتجاوزة: ${skipped}`);
  console.log(`أخطاء المصادر: ${errors}`);
  console.log("حالة الأخبار المستوردة: DRAFT");
  console.log("================================\n");
}

main()
  .catch((error) => {
    console.error("\nفشل تشغيل مستورد الأخبار:");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
