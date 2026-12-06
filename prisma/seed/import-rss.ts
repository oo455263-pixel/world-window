
import "dotenv/config";
import Parser from "rss-parser";
import { createHash } from "node:crypto";
import { PrismaClient } from "../../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { getArticleImage } from "./image-utils";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const MAX_ITEMS_PER_SOURCE = 3;

const SOURCE_RULES: Record<string, string[]> = {
  "feeds.bbci.co.uk": [
    "bbc.co.uk",
    "bbc.com",
    "bbci.co.uk",
  ],
  "www.aljazeera.net": [
    "aljazeera.net",
  ],
  "www.skynewsarabia.com": [
    "skynewsarabia.com",
  ],
  "www.france24.com": [
    "france24.com",
  ],
};

type FeedItem = {
  title?: string;
  link?: string;
  enclosure?: unknown;
  mediaContent?: unknown;
  mediaThumbnail?: unknown;
  contentEncoded?: string;
  content?: string;
  image?: unknown;
};

const parser = new Parser({
  customFields: {
    item: [
      ["media:content", "mediaContent"],
      ["media:thumbnail", "mediaThumbnail"],
      ["content:encoded", "contentEncoded"],
    ],
  },
});

function isAllowedHost(hostname: string, domains: string[]) {
  const host = hostname.toLowerCase();

  return domains.some(
    (domain) =>
      host === domain || host.endsWith(`.${domain}`)
  );
}

function normalizeArticleUrl(value: string, sourceUrl: string) {
  const url = new URL(value, sourceUrl);

  if (!["https:", "http:"].includes(url.protocol)) {
    throw new Error("نوع رابط الخبر غير مسموح.");
  }

  url.hash = "";

  const trackingParameters = [
    "traffic_source",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "fbclid",
    "gclid",
  ];

  for (const key of trackingParameters) {
    url.searchParams.delete(key);
  }

  return url.toString();
}

function findImage(value: unknown): string | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const result = findImage(item);
      if (result) return result;
    }

    return null;
  }

  if (!value || typeof value !== "object") {
    return null;
  }

  const data = value as Record<string, unknown>;

  if (typeof data.url === "string") {
    return data.url;
  }

  if (data.$ && typeof data.$ === "object") {
    const attributes = data.$ as Record<string, unknown>;

    if (typeof attributes.url === "string") {
      return attributes.url;
    }
  }

  return null;
}

function extractRssImage(item: FeedItem): string | null {
  const candidates = [
    item.enclosure,
    item.mediaContent,
    item.mediaThumbnail,
    item.image,
  ];

  for (const candidate of candidates) {
    const image = findImage(candidate);

    if (image) return image;
  }

  const html = [
    item.contentEncoded,
    item.content,
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ");

  const match = html.match(
    /<img\b[^>]*\bsrc=["']([^"']+)["']/i
  );

  return match?.[1] || null;
}

function makeSlug(originalUrl: string) {
  const hash = createHash("sha256")
    .update(originalUrl)
    .digest("hex")
    .slice(0, 16);

  return `news-${hash}`;
}

function chooseCategory(title: string) {
  if (/العراق|بغداد|البصرة|الموصل|كربلاء|النجف|نينوى/.test(title)) {
    return "iraq";
  }

  if (/رياضة|كرة القدم|الدوري|مباراة|منتخب|بطولة|لاعب/.test(title)) {
    return "sports";
  }

  if (/اقتصاد|اقتصادي|الدولار|النفط|الأسعار|التضخم|البنك المركزي/.test(title)) {
    return "economy";
  }

  if (/تقنية|تكنولوجيا|ذكاء اصطناعي|هاتف|تطبيق|منصة رقمية/.test(title)) {
    return "technology";
  }

  if (/صحة|صحي|مستشفى|مرض|لقاح|دواء|طبي|أطباء/.test(title)) {
    return "health";
  }

  if (/ثقافة|فنون|فنان|كتاب|سينما|مهرجان|موسيقى/.test(title)) {
    return "culture";
  }

  if (/سياسة|سياسي|انتخابات|برلمان|حكومة|رئيس|وزير|دبلوماسي/.test(title)) {
    return "politics";
  }

  return "world";
}

function makeDraftContent(originalUrl: string) {
  return [
    "هذا الخبر مستورد للمراجعة التحريرية.",
    "",
    "يجب إعداد صياغة أصلية والتحقق من الوقائع وحقوق الصورة قبل النشر.",
    "",
    `المصدر الأصلي: ${originalUrl}`,
  ].join("\n");
}

async function main() {
  console.log("بدء استيراد الأخبار...\n");

  const author = await prisma.user.findUnique({
    where: {
      email: "editor@nafedat-alalam.local",
    },
  });

  if (!author) {
    throw new Error("لم يتم العثور على حساب فريق التحرير.");
  }

  const categories = await prisma.category.findMany();

  const categoryMap = new Map(
    categories.map((category) => [category.slug, category])
  );

  if (!categoryMap.has("world")) {
    throw new Error("تصنيف العالم غير موجود في قاعدة البيانات.");
  }

  const sources = await prisma.source.findMany({
    where: {
      isActive: true,
      type: "RSS",
    },
  });

  let imported = 0;
  let skipped = 0;
  let failed = 0;

  for (const source of sources) {
    console.log("\n--------------------------------");
    console.log("المصدر:", source.name);


    const sourceHost = new URL(source.url).hostname;
const allowedDomains = SOURCE_RULES[sourceHost];

if (!allowedDomains) {
  console.log("مصدر RSS غير معتمد، تم تجاوزه.");
  skipped++;
  continue;
}

           try {
      const feed = await parser.parseURL(source.url);

      const items = feed.items
        .filter((item) => item.title && item.link)
        .slice(0, MAX_ITEMS_PER_SOURCE);

      for (const rawItem of items) {
        try {
          const item = rawItem as FeedItem;
          const title = item.title?.trim();

          if (!title || !item.link) {
            skipped++;
            continue;
          }

          const originalUrl = normalizeArticleUrl(
            item.link,
            source.url
          );

          const articleHost = new URL(originalUrl).hostname;

          if (!isAllowedHost(articleHost, allowedDomains)) {
            console.log("رابط خارج نطاق المصدر، تم تجاوزه.");
            skipped++;
            continue;
          }

          const existing = await prisma.article.findUnique({
            where: { originalUrl },
          });

          if (existing) {
            console.log("خبر مكرر، تم تجاوزه:", title);
            skipped++;
            continue;
          }

          const categorySlug = chooseCategory(title);
          const category =
            categoryMap.get(categorySlug) ||
            categoryMap.get("world");

          if (!category) {
            throw new Error("تعذر تحديد التصنيف.");
          }

          let rssImage = extractRssImage(item);

          if (rssImage) {
            try {
              const imageUrl = new URL(rssImage, originalUrl);

              if (
                ["http:", "https:"].includes(imageUrl.protocol)
              ) {
                rssImage = imageUrl.toString();
              } else {
                rssImage = null;
              }
            } catch {
              rssImage = null;
            }
          }

          const imageResult = await getArticleImage(
            originalUrl,
            rssImage
          );

          const slug = makeSlug(originalUrl);

          await prisma.article.create({
            data: {
              title,
              slug,
              summary: null,
              content: makeDraftContent(originalUrl),
              imageUrl: imageResult.url,
              status: "DRAFT",
              originalUrl,
              authorId: author.id,
              categoryId: category.id,
              sourceId: source.id,
            },
          });

          imported++;

          console.log("تم استيراد:", title);
          console.log("التصنيف:", category.name);
          console.log("الصورة:", imageResult.source);
          console.log("الحالة: مسودة");
        } catch (error) {
          failed++;
          console.error("تعذر استيراد خبر:", error);
        }
      }

      await prisma.source.update({
        where: { id: source.id },
        data: { lastFetched: new Date() },
      });
    } catch (error) {
      failed++;
      console.error("تعذر قراءة المصدر:", source.name, error);
    }
  }

  console.log("\n========== ملخص الاستيراد ==========");
  console.log("الأخبار المستوردة:", imported);
  console.log("الأخبار المتجاوزة:", skipped);
  console.log("الأخطاء:", failed);
  console.log("====================================");
}

main()
  .catch((error) => {
    console.error("فشل المستورد:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
