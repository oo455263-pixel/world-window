import { prisma } from "../lib/prisma";

async function main() {
  const sources = await prisma.source.findMany({
    orderBy: { name: "asc" },
    select: {
      name: true,
      url: true,
      type: true,
      isActive: true,
    },
  });

  console.log(JSON.stringify(sources, null, 2));
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
