
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || !stdin.setRawMode) {
      reject(new Error("افتح Terminal تفاعلياً داخل VS Code."));
      return;
    }

    stdout.write(question);

    let value = "";

    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
    };

    const onData = (data: Buffer) => {
      const key = data.toString("utf8");

      if (key === "\u0003") {
        cleanup();
        stdout.write("\nتم إلغاء العملية.\n");
        reject(new Error("تم الإلغاء."));
        return;
      }

      if (key === "\r" || key === "\n") {
        cleanup();
        stdout.write("\n");
        resolve(value);
        return;
      }

      if (key === "\u007f" || key === "\b") {
        value = value.slice(0, -1);
        return;
      }

      if (key.length === 1 && key >= " " && key <= "~") {
        value += key;
      }
    };

    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

async function main() {
  const email = "aa2439974@gmail.com";

  console.log("إنشاء حساب مدير نافذة العالم");
  console.log("البريد:", email);

  const password = await askHidden(
    "أدخل كلمة مرور المدير (مخفية): "
  );

  if (password.length < 12) {
    throw new Error("كلمة المرور يجب أن تكون 12 حرفاً على الأقل.");
  }

  const confirmation = await askHidden(
    "أعد إدخال كلمة المرور للتأكيد (مخفية): "
  );

  if (confirmation !== password) {
    throw new Error("كلمتا المرور غير متطابقتين.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      role: "ADMIN",
    },
    create: {
      name: "مدير نافذة العالم",
      email,
      passwordHash,
      role: "ADMIN",
    },
  });


  console.log("\nتم إنشاء حساب المدير أو تحديثه بنجاح.");
  console.log("البريد:", user.email);
  console.log("الصلاحية:", user.role);
}

main()
  .catch((error) => {
    console.error("\nتعذّر إنشاء حساب المدير:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
