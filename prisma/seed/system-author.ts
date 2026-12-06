
import "dotenv/config";
import { PrismaClient } from "../../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const author = await prisma.user.upsert({
    where: {
      email: "editor@nafedat-alalam.local",
    },
    update: {},
    create: {
      name: "فريق التحرير",
      email: "editor@nafedat-alalam.local",
      passwordHash: "SYSTEM_ACCOUNT_NOT_FOR_LOGIN",
      role: "ADMIN",
    },
  });

  console.log("تم تجهيز حساب فريق التحرير بنجاح!");
  console.log({
    name: author.name,
    email: author.email,
    role: author.role,
  });
}

main()
  .catch((error) => {
    console.error("حدث خطأ:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
