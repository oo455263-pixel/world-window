import { prisma } from "../lib/prisma";

const updates = [
  {
    name: "فرانس 24 عربي",
    oldUrl: "https://www.france24.com/ar/top-stories/rss",
    newUrl: "https://www.france24.com/ar/%D8%A7%D9%84%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1-%D8%A7%D9%84%D9%85%D8%B3%D8%AA%D9%85%D8%B1%D8%A9/rss",
  },
  {
    name: "الجزيرة نت",
    oldUrl: "https://www.aljazeera.net/rss",
    newUrl: "https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9",
  },
];

async function main() {
  for (const item of updates) {
    const result = await prisma.source.updateMany({
      where: {
        name: item.name,
        url: item.oldUrl,
        type: "RSS",
      },
      data: { url: item.newUrl },
    });

    if (result.count !== 1) {
      throw new Error(
        `لم يتم تحديث ${item.name}: عدد السجلات المطابقة ${result.count}`
      );
    }

    console.log(`تم تحديث رابط: ${item.name}`);
  }

  console.log("اكتمل تحديث الرابطين بنجاح.");
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
