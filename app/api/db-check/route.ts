
import { NextResponse } from "next/server";
import { connection } from "next/server";
import { prisma } from "../../../lib/prisma";
import { getSession } from "../../../lib/auth/session";

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      Pragma: "no-cache",
    },
  });
}

export async function GET() {
  await connection();

  try {
    const session = await getSession();

    if (!session) {
      return jsonResponse(
        {
          success: false,
          message: "غير مصرح بالوصول.",
        },
        401
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { role: true },
    });

    if (!user || user.role !== "ADMIN") {
      return jsonResponse(
        {
          success: false,
          message: "غير مصرح بالوصول.",
        },
        403
      );
    }

    const [articles, categories, users, sources] =
      await Promise.all([
        prisma.article.count(),
        prisma.category.count(),
        prisma.user.count(),
        prisma.source.count(),
      ]);

    return jsonResponse({
      success: true,
      database: "connected",
      counts: {
        articles,
        categories,
        users,
        sources,
      },
    });
  } catch (error) {
    console.error("Database check failed:", error);

    return jsonResponse(
      {
        success: false,
        message: "تعذر الاتصال بقاعدة البيانات.",
      },
      500
    );
  }
}
