
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { load } from "cheerio";

import { prisma } from "../../../../../../lib/prisma";
import { requireAdmin } from "../../../../../../lib/auth/session";
import { readRssFeed } from "../../../../../../lib/rss/reader";

const MAX_IMPORT_PER_RUN = 10;

function cleanText(value: unknown, maxLength = 1600): string {
  if (typeof value !== "string") return "";

  const $ = load(value);
  $("script, style, noscript").remove();

  return $.text()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function safeArticleUrl(value: string): string | null {
  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443")
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function createSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return `${base || "news"}-${randomUUID().slice(0, 8)}`;
}

function isUniqueConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireAdmin();
    const { id } = await context.params;

    const rawBody = await request.text();

    if (rawBody.length > 16_384) {
      return NextResponse.json(
        { error: "حجم الطلب أكبر من المسموح." },
        { status: 413 },
      );
    }

    let body: unknown;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "بيانات الطلب غير صالحة." },
        { status: 400 },
      );
    }

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "بيانات الطلب غير صالحة." },
        { status: 400 },
      );
    }

    const data = body as Record<string, unknown>;

    const categoryId =
      typeof data.categoryId === "string"
        ? data.categoryId.trim()
        : "";

    const selectedLinks = data.selectedLinks;

    if (!categoryId) {
      return NextResponse.json(
        { error: "يرجى اختيار تصنيف الأخبار." },
        { status: 400 },
      );
    }

    if (
      !Array.isArray(selectedLinks) ||
      selectedLinks.length === 0 ||
      selectedLinks.length > MAX_IMPORT_PER_RUN ||
      !selectedLinks.every(
        (link) => typeof link === "string" && link.length <= 2048,
      )
    ) {
      return NextResponse.json(
        { error: "يرجى اختيار خبر واحد على الأقل، وبحد أقصى 10 أخبار." },
        { status: 400 },
      );
    }

    const requestedLinks = [
      ...new Set(
        selectedLinks
          .map((link: string) => safeArticleUrl(link))
          .filter((link): link is string => link !== null),
      ),
    ];

    if (requestedLinks.length !== selectedLinks.length) {
      return NextResponse.json(
        { error: "توجد روابط غير صالحة ضمن الأخبار المختارة." },
        { status: 400 },
      );
    }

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

    const category = await prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });

    if (!category) {
      return NextResponse.json(
        { error: "التصنيف المحدد غير موجود." },
        { status: 400 },
      );
    }

    // نعيد قراءة المصدر للتأكد أن الروابط المختارة ما زالت موجودة فيه.
    const feedItems = await readRssFeed(source.url);

    const selectedItems = feedItems.filter((item) => {
      const link = safeArticleUrl(item.link);
      return link !== null && requestedLinks.includes(link);
    });

    if (selectedItems.length !== requestedLinks.length) {
      return NextResponse.json(
        {
          error: "بعض الأخبار المختارة لم تعد موجودة في المصدر. أعد المعاينة.",
        },
        { status: 409 },
      );
    }

    let imported = 0;
    let skipped = 0;
    let failed = 0;

    for (const item of selectedItems) {
      const originalUrl = safeArticleUrl(item.link);
      const title = cleanText(item.title, 300);

      if (!originalUrl || !title) {
        skipped++;
        continue;
      }

      const existing = await prisma.article.findUnique({
        where: { originalUrl },
        select: { id: true },
      });

      if (existing) {
        skipped++;
        continue;
      }

      const excerpt = cleanText(
        item.summary || item.content,
        1600,
      );

      const summary = cleanText(
        item.summary || excerpt,
        400,
      );

      try {
        await prisma.article.create({
          data: {
            title,
            slug: createSlug(title),
            summary: summary || null,
            content: excerpt || title,
            imageUrl: item.imageUrl,
            originalUrl,

            // الاحتفاظ بنسخة مستقلة من بيانات المصدر الأصلي.
            originalTitle: title,
            originalContent: excerpt || title,

            // جميع الأخبار المستوردة تبقى مسودات للمراجعة.
            status: "DRAFT",
            authorId: session.userId,
            categoryId: category.id,
            sourceId: source.id,
          },
        });

        imported++;
      } catch (error) {
        if (isUniqueConflict(error)) {
          skipped++;
        } else {
          console.error("RSS article import failed:", error);
          failed++;
        }
      }
    }

    await prisma.source.update({
      where: { id: source.id },
      data: { lastFetched: new Date() },
    });

    return NextResponse.json({
      success: true,
      source: source.name,
      selected: requestedLinks.length,
      imported,
      skipped,
      failed,
      message: "اكتمل الحفظ. جميع الأخبار الجديدة محفوظة كمسودات.",
    });
  } catch (error) {
    console.error("RSS import error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "تعذرت عملية استيراد الأخبار.",
      },
      { status: 500 },
    );
  }
}
