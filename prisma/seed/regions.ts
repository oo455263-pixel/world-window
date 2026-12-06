import { PrismaClient } from "../../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const regions = [
  {
    name: "العراق",
    slug: "iraq",
    description: "أخبار العراق والمحافظات",
    sortOrder: 1,
  },
  {
    name: "العالم العربي",
    slug: "arab-world",
    description: "أخبار الدول العربية",
    sortOrder: 2,
  },
  {
    name: "العالم",
    slug: "world",
    description: "أخبار دول العالم",
    sortOrder: 3,
  },
];

async function main() {
  for (const region of regions) {
    await prisma.region.upsert({
      where: { slug: region.slug },
      update: {
        name: region.name,
        description: region.description,
        sortOrder: region.sortOrder,
        isActive: true,
      },
      create: region,
    });
  }

  console.log("تم إعداد المناطق الجغرافية بنجاح!");
}

main()
  .catch((error) => {
    console.error("حدث خطأ أثناء إعداد المناطق:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
