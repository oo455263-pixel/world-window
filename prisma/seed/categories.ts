import { PrismaClient } from "../../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const categories = [
  {
    name: "السياسة",
    slug: "politics",
    description: "الأخبار والتطورات السياسية",
    sortOrder: 1,
  },
  {
    name: "الاقتصاد",
    slug: "economy",
    description: "الاقتصاد والأسواق والأعمال",
    sortOrder: 2,
  },
  {
    name: "التكنولوجيا",
    slug: "technology",
    description: "التقنية والذكاء الاصطناعي والابتكار",
    sortOrder: 3,
  },
  {
    name: "الرياضة",
    slug: "sports",
    description: "الأخبار والبطولات الرياضية",
    sortOrder: 4,
  },
  {
    name: "العلوم والصحة",
    slug: "science-health",
    description: "الاكتشافات العلمية والصحة والطب",
    sortOrder: 5,
  },
  {
    name: "الثقافة والمجتمع",
    slug: "culture-society",
    description: "الثقافة والفنون والمجتمع والكتب",
    sortOrder: 6,
  },
];

async function main() {
  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        description: category.description,
        sortOrder: category.sortOrder,
        isActive: true,
      },
      create: {
        ...category,
        isActive: true,
      },
    });
  }

  console.log("تم إعداد الأقسام التحريرية الستة بنجاح!");
}

main()
  .catch((error) => {
    console.error("حدث خطأ أثناء إعداد التصنيفات:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
