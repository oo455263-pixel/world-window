
import { NextResponse } from "next/server";

import { prisma } from "../../../../../../lib/prisma";
import { requireAdmin } from "../../../../../../lib/auth/session";
import { readRssFeed } from "../../../../../../lib/rss/reader";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();

    const { id } = await context.params;

    const source = await prisma.source.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        url: true,
        type: true,
        isActive: true,
      },
    });

    if (!source) {
      return NextResponse.json(
        { error: "المصدر غير موجود." },
        { status: 404 },
      );
    }

    if (!source.isActive || source.type !== "RSS") {
      return NextResponse.json(
        { error: "المصدر غير مفعل أو ليس من نوع RSS." },
        { status: 400 },
      );
    }

    const items = await readRssFeed(source.url);

    const preview = items.slice(0, 10).map((item) => {
      let originalUrl: string | null = null;

      try {
        const url = new URL(item.link);

        if (
          url.protocol === "https:" &&
          !url.username &&
          !url.password &&
          (!url.port || url.port === "443")
        ) {
          originalUrl = url.toString();
        }
      } catch {
        originalUrl = null;
      }

      return {
        title: item.title.slice(0, 300),
        link: originalUrl,
        summary: item.summary.slice(0, 400),
        imageUrl: item.imageUrl,
        publishedAt: item.publishedAt?.toISOString() ?? null,
        eligible: Boolean(originalUrl && item.title.trim()),
      };
    });

    const existingUrls = preview
      .filter((item) => item.link !== null)
      .map((item) => item.link as string);

    const existingArticles = existingUrls.length
      ? await prisma.article.findMany({
          where: {
            originalUrl: { in: existingUrls },
          },
          select: { originalUrl: true },
        })
      : [];

    const existingSet = new Set(
      existingArticles.map((article) => article.originalUrl),
    );

    const results = preview.map((item) => ({
      ...item,
      duplicate: item.link ? existingSet.has(item.link) : false,
    }));

    return NextResponse.json({
      success: true,
      source: source.name,
      fetched: items.length,
      preview: results,
      message: "هذه معاينة فقط. لم يتم حفظ أي خبر.",
    });
  } catch (error) {
    console.error("RSS preview error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "تعذرت معاينة الأخبار.",
      },
      { status: 500 },
    );
  }
}
