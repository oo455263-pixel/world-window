
import { PrismaClient } from "../../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const sources = [
  {
    name: "BBC عربي",
    url: "https://feeds.bbci.co.uk/arabic/rss.xml",
  },
  {
    name: "الجزيرة نت",
    url: "https://www.aljazeera.net/rss",
  },
  {
    name: "سكاي نيوز عربية",
    url: "https://www.skynewsarabia.com/rss",
  },
  {
    name: "فرانس 24 عربي",
    url: "https://www.france24.com/ar/top-stories/rss",
  },
];

async function main() {
  for (const source of sources) {
    await prisma.source.upsert({
      where: { url: source.url },
      update: {
        name: source.name,
        isActive: true,
      },
      create: {
        ...source,
        type: "RSS",
        isActive: true,
      },
    });
  }

  const total = await prisma.source.count();

  console.log("تمت إضافة مصادر الأخبار بنجاح!");
  console.log(`إجمالي المصادر في قاعدة البيانات: ${total}`);
}

main()
  .catch((error) => {
    console.error("حدث خطأ أثناء إضافة المصادر:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
